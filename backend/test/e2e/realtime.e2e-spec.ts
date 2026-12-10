import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  DI_TOKEN,
  ERROR_CODE,
  NOTIFICATION_KIND,
  ROLE,
  THROTTLE_KEY_PREFIX,
  WS_CLIENT_EVENT,
  WS_NAMESPACE,
  WS_SERVER_EVENT,
  type Role,
} from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'realtime.e2e.test';
const MARK = 'e2e-rt';
const EVENT_TIMEOUT_MS = 15_000;

interface Message<TData = Record<string, unknown>> {
  id: string;
  type: string;
  version: number;
  data: TData;
}

interface Ack {
  ok: boolean;
  room?: string;
  snapshot?: Record<string, unknown>;
  error?: { code: string };
}

describe('Realtime gateway (e2e)', () => {
  let app: INestApplication<App>;
  let worker: TestingModule;
  let prisma: PrismaService;
  let redis: Redis;
  let url: string;
  let seller: TestUser;
  let buyer: TestUser;
  let rival: TestUser;
  let categoryId: string;
  const sockets: Socket[] = [];
  const http = () => request(app.getHttpServer());

  const cleanup = async () => {
    const users = { email: { endsWith: DOMAIN } };
    await prisma.ledgerEntry.deleteMany({ where: { seller: { user: users } } });
    await prisma.payout.deleteMany({ where: { seller: { user: users } } });
    await prisma.order.deleteMany({ where: { customer: users } });
    await prisma.product.deleteMany({ where: { seller: { user: users } } });
    await prisma.category.deleteMany({ where: { slug: { startsWith: MARK } } });
    await prisma.user.deleteMany({ where: users });
  };

  const user = async (name: string, roles: Role[]) => {
    const keys = await redis.keys(`${THROTTLE_KEY_PREFIX}:*`);
    if (keys.length > 0) await redis.del(...keys);
    return createUser(app, prisma, `${name}@${DOMAIN}`, roles);
  };

  const connect = async (token?: string) => {
    const socket = io(`${url}${WS_NAMESPACE}`, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return socket;
  };

  const subscribe = (socket: Socket, channel: string, id: string) =>
    socket
      .timeout(EVENT_TIMEOUT_MS)
      .emitWithAck(WS_CLIENT_EVENT.SUBSCRIBE, { channel, id }) as Promise<Ack>;

  const next = <TData = Record<string, unknown>>(
    socket: Socket,
    event: string,
    accept: (message: Message<TData>) => boolean = () => true,
  ) =>
    new Promise<Message<TData>>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off(event, listener);
        reject(new Error(`No "${event}" within ${EVENT_TIMEOUT_MS}ms`));
      }, EVENT_TIMEOUT_MS);
      const listener = (message: Message<TData>) => {
        if (!accept(message)) return;
        clearTimeout(timer);
        socket.off(event, listener);
        resolve(message);
      };
      socket.on(event, listener);
    });

  const fixedProduct = async (stock: number) =>
    (
      await prisma.product.create({
        data: {
          sellerId: seller.id,
          categoryId,
          type: 'FIXED_PRICE',
          status: 'ACTIVE',
          title: `${MARK} kettle`,
          description: 'fixture',
          price: 2_500,
          stock,
        },
      })
    ).id;

  const auctionLot = async () =>
    (
      await prisma.product.create({
        data: {
          sellerId: seller.id,
          categoryId,
          type: 'AUCTION',
          status: 'ACTIVE',
          title: `${MARK} watch`,
          description: 'fixture',
          stock: 1,
          auction: {
            create: {
              startPrice: 10_000,
              bidStep: 500,
              currentPrice: 10_000,
              status: 'ACTIVE',
              startsAt: new Date(Date.now() - 60_000),
              endsAt: new Date(Date.now() + 60 * 60_000),
            },
          },
        },
      })
    ).id;

  const bid = (bidder: TestUser, productId: string, amount: number) =>
    http()
      .post(`/api/v1/auctions/${productId}/bids`)
      .set(bidder.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({ amount })
      .expect(201);

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    url = await app.getUrl();
    prisma = app.get(PrismaService);
    redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    await cleanup();

    seller = await user('seller', [ROLE.CUSTOMER, ROLE.SELLER]);
    await prisma.sellerProfile.create({
      data: {
        userId: seller.id,
        storeName: `${MARK} store`,
        status: 'APPROVED',
      },
    });
    buyer = await user('buyer', [ROLE.CUSTOMER]);
    rival = await user('rival', [ROLE.CUSTOMER]);
    categoryId = (
      await prisma.category.create({
        data: { name: 'Realtime e2e', slug: `${MARK}-cat` },
      })
    ).id;

    worker = await createTestWorker();
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await worker?.close();
    await cleanup();
    await app.close();
  });

  it('refuses a bad token and returns a snapshot for public subscriptions', async () => {
    await expect(connect('not-a-jwt')).rejects.toMatchObject({
      data: { code: ERROR_CODE.ACCESS_TOKEN_INVALID },
    });

    const productId = await fixedProduct(5);
    const viewer = await connect();
    expect(await subscribe(viewer, 'product', productId)).toMatchObject({
      ok: true,
      room: `product:${productId}`,
      snapshot: { productId, stock: 5, available: true },
    });
    expect(await subscribe(viewer, 'auction', randomUUID())).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.NOT_FOUND },
    });
    expect(await subscribe(viewer, 'user', buyer.id)).toMatchObject({
      ok: false,
      error: { code: ERROR_CODE.VALIDATION_FAILED },
    });
  });

  it('pushes stock, order and seller events after checkout', async () => {
    const productId = await fixedProduct(5);
    const viewer = await connect();
    await subscribe(viewer, 'product', productId);
    const customer = await connect(buyer.token);
    const store = await connect(seller.token);

    const stock = next<{ stock: number }>(
      viewer,
      WS_SERVER_EVENT.STOCK_UPDATED,
    );
    const paid = next<{ orderStatus: string }>(
      customer,
      WS_SERVER_EVENT.ORDER_UPDATED,
    );
    const sellerOrder = next<{ orderId: string; subtotal: number }>(
      store,
      WS_SERVER_EVENT.SELLER_ORDER_CREATED,
    );

    await http()
      .put(`/api/v1/cart/items/${productId}`)
      .set(buyer.auth)
      .send({ quantity: 2 })
      .expect(200);
    const order = await http()
      .post('/api/v1/checkout')
      .set(buyer.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({})
      .expect(201);

    expect((await stock).data).toMatchObject({ productId, stock: 3 });
    expect((await paid).data).toMatchObject({
      orderId: order.body.id,
      orderStatus: 'NEW',
      sellerOrderStatus: 'NEW',
    });
    expect((await sellerOrder).data).toMatchObject({
      orderId: order.body.id,
      subtotal: 5_000,
    });

    const sellerOrderId = order.body.sellerOrders[0].id as string;
    const processing = next<{ sellerOrderStatus: string }>(
      customer,
      WS_SERVER_EVENT.ORDER_UPDATED,
      (message) => message.data.sellerOrderStatus === 'PROCESSING',
    );
    await http()
      .post(`/api/v1/seller/orders/${sellerOrderId}/process`)
      .set(seller.auth)
      .expect(200);
    expect((await processing).data).toMatchObject({
      sellerOrderId,
      previousStatus: 'NEW',
    });
  });

  it('broadcasts bids to viewers, warns the outbid leader and resyncs after reconnect', async () => {
    const productId = await auctionLot();
    const viewer = await connect();
    await subscribe(viewer, 'auction', productId);
    const leader = await connect(rival.token);
    await subscribe(leader, 'auction', productId);

    const leaderUpdate = next<{ isMine: boolean }>(
      leader,
      WS_SERVER_EVENT.AUCTION_UPDATED,
    );
    await bid(rival, productId, 10_000);
    const firstUpdate = await next<{ currentPrice: number }>(
      viewer,
      WS_SERVER_EVENT.AUCTION_UPDATED,
    );
    expect(firstUpdate.data).toEqual({
      productId,
      status: 'ACTIVE',
      round: 1,
      currentPrice: 10_000,
      minNextBid: 10_500,
      bidsCount: 1,
      endsAt: expect.any(String),
      isMine: false,
    });
    expect((await leaderUpdate).data.isMine).toBe(true);

    const outbid = next<{ kind: string }>(leader, WS_SERVER_EVENT.NOTIFICATION);
    const secondUpdate = next<{ currentPrice: number }>(
      viewer,
      WS_SERVER_EVENT.AUCTION_UPDATED,
    );
    const leaderOutbid = next<{ isMine: boolean }>(
      leader,
      WS_SERVER_EVENT.AUCTION_UPDATED,
      (message) => message.data.isMine === false,
    );
    await bid(buyer, productId, 10_500);
    expect((await outbid).data).toEqual({
      kind: NOTIFICATION_KIND.AUCTION_OUTBID,
      productId,
      currentPrice: 10_500,
      minNextBid: 11_000,
    });
    const second = await secondUpdate;
    expect(second.version).toBeGreaterThan(firstUpdate.version);
    expect((await leaderOutbid).version).toBe(second.version);

    viewer.disconnect();
    await bid(rival, productId, 12_000);

    const returning = await connect();
    const resync = await subscribe(returning, 'auction', productId);
    expect(resync.snapshot).toMatchObject({
      currentPrice: 12_000,
      minNextBid: 12_500,
      bidsCount: 3,
      isMine: false,
    });
    expect(resync.snapshot).not.toHaveProperty('leadingBidderId');
    const leaderResync = await subscribe(leader, 'auction', productId);
    expect(leaderResync.snapshot).toMatchObject({ isMine: true });
    expect(resync.snapshot!.version as number).toBeGreaterThan(second.version);
  });
});
