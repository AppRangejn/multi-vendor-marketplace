import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  DI_TOKEN,
  ERROR_CODE,
  ROLE,
  THROTTLE_KEY_PREFIX,
  type Role,
} from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { AuctionSchedulerService } from '../../src/modules/bidding/services/auction-scheduler.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'auctions.e2e.test';
const MARK = 'e2e-auc';
const WAIT = { timeout: 20_000, interval: 200 };
const START_PRICE = 10_000;
const BID_STEP = 500;
const BIDDERS = 10;

interface AuctionBody {
  productId: string;
  status: string;
  round: number;
  currentPrice: number;
  minNextBid: number;
  bidsCount: number;
  isMine: boolean;
  checkoutDeadline: string | null;
  serverTime: string;
}

interface BidResultBody {
  bid: { id: string; amount: number; bidder: { displayName: string } };
  auction: AuctionBody;
}

interface OrderBody {
  id: string;
  totalAmount: number;
  sellerOrders: {
    id: string;
    items: { productId: string; unitPrice: number; isAuctionWin: boolean }[];
  }[];
}

describe('Auctions & bidding (e2e)', () => {
  let app: INestApplication<App>;
  let worker: TestingModule;
  let prisma: PrismaService;
  let redis: Redis;
  let scheduler: AuctionSchedulerService;
  let seller: TestUser;
  let admin: TestUser;
  let bidders: TestUser[];
  let categoryId: string;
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

  const resetThrottle = async () => {
    const keys = await redis.keys(`${THROTTLE_KEY_PREFIX}:*`);
    if (keys.length > 0) await redis.del(...keys);
  };

  const user = async (name: string, roles: Role[]) => {
    await resetThrottle();
    return createUser(app, prisma, `${name}@${DOMAIN}`, roles);
  };

  const inMinutes = (minutes: number) =>
    new Date(Date.now() + minutes * 60_000).toISOString();

  const publishLot = async (title: string) => {
    const lot = await http()
      .post('/api/v1/seller/products')
      .set(seller.auth)
      .send({
        type: 'AUCTION',
        categoryId,
        title: `${MARK} ${title}`,
        description: 'fixture',
        auction: {
          startPrice: START_PRICE,
          bidStep: BID_STEP,
          endsAt: inMinutes(60),
        },
      })
      .expect(201);
    const id = lot.body.id as string;
    await http()
      .post(`/api/v1/seller/products/${id}/submit`)
      .set(seller.auth)
      .expect(200);
    await http()
      .post(`/api/v1/admin/products/${id}/approve`)
      .set(admin.auth)
      .expect(200);
    return id;
  };

  const auctionOf = async (id: string, viewer?: TestUser) => {
    const req = http().get(`/api/v1/auctions/${id}`);
    if (viewer) void req.set(viewer.auth);
    return (await req.expect(200)).body as AuctionBody;
  };

  const bid = (
    bidder: TestUser,
    id: string,
    amount: number,
    key = `e2e-${randomUUID()}`,
  ) =>
    http()
      .post(`/api/v1/auctions/${id}/bids`)
      .set(bidder.auth)
      .set('Idempotency-Key', key)
      .send({ amount });

  const checkout = (customer: TestUser, id: string) =>
    http()
      .post(`/api/v1/auctions/${id}/checkout`)
      .set(customer.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({});

  const endBidding = async (id: string) => {
    await prisma.auction.update({
      where: { productId: id },
      data: {
        startsAt: new Date(Date.now() - 60 * 60_000),
        endsAt: new Date(Date.now() - 1_000),
      },
    });
  };

  const closeLot = async (id: string) => {
    await endBidding(id);
    await scheduler.closeDue();
    return auctionOf(id);
  };

  beforeAll(async () => {
    app = await createTestApp();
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
    admin = await user('admin', [ROLE.ADMIN]);
    bidders = [];
    for (let index = 0; index < BIDDERS; index++) {
      bidders.push(await user(`bidder${index}`, [ROLE.CUSTOMER]));
    }
    categoryId = (
      await prisma.category.create({
        data: { name: 'Auctions e2e', slug: `${MARK}-cat` },
      })
    ).id;

    worker = await createTestWorker();
    scheduler = worker.get(AuctionSchedulerService);
  });

  beforeEach(async () => {
    await resetThrottle();
  });

  afterAll(async () => {
    await worker?.close();
    await cleanup();
    await app.close();
  });

  it('keeps the auction consistent under concurrent bids and sells the lot to the winner', async () => {
    const id = await publishLot('watch');
    const opened = await auctionOf(id);
    expect(opened).toMatchObject({
      status: 'ACTIVE',
      round: 1,
      currentPrice: START_PRICE,
      minNextBid: START_PRICE,
      bidsCount: 0,
    });

    await bid(seller, id, START_PRICE)
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.CANNOT_BID_OWN_AUCTION),
      );
    await bid(bidders[0], id, START_PRICE - 1)
      .expect(422)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.BID_TOO_LOW));

    const amounts = bidders.map((_, index) => START_PRICE + index * BID_STEP);
    const responses = await Promise.all(
      bidders.map((bidder, index) => bid(bidder, id, amounts[index])),
    );
    const accepted = responses
      .filter((res) => res.status === 201)
      .map((res) => res.body as BidResultBody)
      .sort((a, b) => a.auction.bidsCount - b.auction.bidsCount);
    for (const res of responses.filter((r) => r.status !== 201)) {
      expect(res.status).toBe(422);
      expect(res.body.code).toBe(ERROR_CODE.BID_TOO_LOW);
    }
    expect(accepted.map((r) => r.auction.bidsCount)).toEqual(
      accepted.map((_, index) => index + 1),
    );
    for (let index = 1; index < accepted.length; index++) {
      expect(accepted[index].bid.amount).toBeGreaterThanOrEqual(
        accepted[index - 1].bid.amount + BID_STEP,
      );
    }

    const top = amounts.at(-1)!;
    const afterRace = await auctionOf(id);
    expect(afterRace).toMatchObject({
      currentPrice: top,
      bidsCount: accepted.length,
      isMine: false,
      minNextBid: top + BID_STEP,
    });
    expect(afterRace).not.toHaveProperty('leadingBidderId');
    expect(afterRace).not.toHaveProperty('winnerId');
    expect((await auctionOf(id, bidders.at(-1))).isMine).toBe(true);
    expect((await auctionOf(id, bidders[0])).isMine).toBe(false);
    expect(await prisma.bid.count({ where: { auctionId: id } })).toBe(
      accepted.length,
    );

    const sameAmount = afterRace.minNextBid;
    const contenders = bidders.slice(0, 5);
    const tied = await Promise.all(
      contenders.map((bidder) => bid(bidder, id, sameAmount)),
    );
    expect(tied.filter((res) => res.status === 201)).toHaveLength(1);
    expect(
      tied.filter((res) => res.body.code === ERROR_CODE.BID_TOO_LOW),
    ).toHaveLength(contenders.length - 1);

    const key = `e2e-${randomUUID()}`;
    const final = sameAmount + BID_STEP * 4;
    const first = await bid(bidders[7], id, final, key).expect(201);
    const replay = await bid(bidders[7], id, final, key).expect(201);
    expect(replay.body.bid.id).toBe(first.body.bid.id);
    expect(replay.body.bid.bidder.displayName).toBe('B***');
    await bid(bidders[7], id, final + BID_STEP, key)
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.IDEMPOTENCY_KEY_REUSED),
      );
    const leader = await auctionOf(id, bidders[7]);
    expect(leader).toMatchObject({
      currentPrice: final,
      bidsCount: accepted.length + 2,
      isMine: true,
    });

    const recent = await http().get(`/api/v1/auctions/${id}/bids`).expect(200);
    expect(recent.body[0]).toMatchObject({
      amount: final,
      bidder: { displayName: 'B***', isMine: false },
    });
    expect(recent.body[0].bidder).not.toHaveProperty('id');
    expect(recent.body).toHaveLength(accepted.length + 2);
    const own = await http()
      .get(`/api/v1/auctions/${id}/bids`)
      .set(bidders[7].auth)
      .expect(200);
    expect(own.body[0].bidder.isMine).toBe(true);
    await http()
      .get(`/api/v1/auctions/${id}`)
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);

    const lot = await http()
      .get(`/api/v1/seller/products/${id}`)
      .set(seller.auth)
      .expect(200);
    await http()
      .patch(`/api/v1/seller/products/${id}`)
      .set(seller.auth)
      .send({ version: lot.body.version, title: `${MARK} renamed` })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.AUCTION_LOCKED));

    await endBidding(id);
    await bid(bidders[1], id, final + BID_STEP)
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.AUCTION_ENDED));

    await scheduler.closeDue();
    const won = await auctionOf(id, bidders[7]);
    expect(won).toMatchObject({
      status: 'AWAITING_CHECKOUT',
      isMine: true,
      currentPrice: final,
    });
    expect((await auctionOf(id, bidders[1])).isMine).toBe(false);
    expect(new Date(won.checkoutDeadline!).getTime()).toBeGreaterThan(
      Date.now(),
    );

    await checkout(bidders[1], id)
      .expect(403)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.AUCTION_NOT_WON_BY_USER),
      );
    const placed = await checkout(bidders[7], id).expect(201);
    const order = placed.body as OrderBody;
    expect(order.totalAmount).toBe(final);
    expect(order.sellerOrders[0].items).toEqual([
      expect.objectContaining({
        productId: id,
        unitPrice: final,
        isAuctionWin: true,
      }),
    ]);
    await checkout(bidders[7], id)
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.CONFLICT));

    await vi.waitFor(async () => {
      const sold = await prisma.auction.findUniqueOrThrow({
        where: { productId: id },
        include: { product: true },
      });
      expect(sold.status).toBe('SOLD');
      expect(sold.product.stock).toBe(0);
    }, WAIT);
    await checkout(bidders[7], id).expect(403);

    const relist = () =>
      http()
        .post(`/api/v1/seller/auctions/${id}/relist`)
        .set(seller.auth)
        .send({ endsAt: inMinutes(30) });
    await relist()
      .expect(409)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION),
      );

    await http()
      .post(`/api/v1/seller/orders/${order.sellerOrders[0].id}/cancel`)
      .set(seller.auth)
      .send({ reason: 'Lot was damaged in storage' })
      .expect(200);
    const relisted = await relist().expect(200);
    expect(relisted.body).toMatchObject({ status: 'ACTIVE', round: 2 });
    const product = await prisma.product.findUniqueOrThrow({
      where: { id },
    });
    expect(product.stock).toBe(1);
  });

  it('returns the lot to the seller when the winning sub-order is cancelled', async () => {
    const id = await publishLot('clock');
    await bid(bidders[4], id, START_PRICE).expect(201);
    expect(await closeLot(id)).toMatchObject({ status: 'AWAITING_CHECKOUT' });
    const order = (await checkout(bidders[4], id).expect(201))
      .body as OrderBody;

    await vi.waitFor(async () => {
      const sold = await prisma.auction.findUniqueOrThrow({
        where: { productId: id },
        include: { product: true },
      });
      expect(sold.status).toBe('SOLD');
      expect(sold.product.stock).toBe(0);
    }, WAIT);

    await http()
      .post(`/api/v1/seller/orders/${order.sellerOrders[0].id}/cancel`)
      .set(seller.auth)
      .send({ reason: 'Lot turned out to be broken' })
      .expect(200);

    await vi.waitFor(async () => {
      const returned = await prisma.auction.findUniqueOrThrow({
        where: { productId: id },
        include: { product: true },
      });
      expect(returned).toMatchObject({
        status: 'UNSOLD',
        winnerId: null,
        checkoutDeadline: null,
      });
      expect(returned.product.stock).toBe(1);
    }, WAIT);
    const unsold = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: id, eventType: 'auction.unsold' },
      orderBy: { createdAt: 'desc' },
    });
    expect(unsold.payload).toMatchObject({
      reason: 'sale_cancelled',
      previousWinnerId: bidders[4].id,
    });

    await checkout(bidders[4], id).expect(403);
    await http()
      .post(`/api/v1/seller/auctions/${id}/relist`)
      .set(seller.auth)
      .send({ endsAt: inMinutes(30) })
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({ status: 'ACTIVE', round: 2 }),
      );
  });

  it('relists the lot into a new round when the winner misses the checkout window', async () => {
    const id = await publishLot('lamp');
    await bid(bidders[2], id, START_PRICE).expect(201);
    expect(await closeLot(id)).toMatchObject({
      status: 'AWAITING_CHECKOUT',
      isMine: false,
    });
    expect((await auctionOf(id, bidders[2])).isMine).toBe(true);

    await prisma.auction.update({
      where: { productId: id },
      data: { checkoutDeadline: new Date(Date.now() - 1_000) },
    });
    await checkout(bidders[2], id)
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.AUCTION_ENDED));

    await scheduler.expireCheckouts();
    const relisted = await auctionOf(id);
    expect(relisted).toMatchObject({
      status: 'ACTIVE',
      round: 2,
      currentPrice: START_PRICE,
      bidsCount: 0,
      isMine: false,
      checkoutDeadline: null,
    });
    expect((await auctionOf(id, bidders[2])).isMine).toBe(false);
    await http()
      .get(`/api/v1/auctions/${id}/bids`)
      .expect(200)
      .expect((res) => expect(res.body).toEqual([]));
    await bid(bidders[3], id, START_PRICE).expect(201);
  });

  it('lets the seller relist an unsold lot with new terms', async () => {
    const id = await publishLot('vase');
    expect(await closeLot(id)).toMatchObject({
      status: 'UNSOLD',
      isMine: false,
    });
    await bid(bidders[0], id, START_PRICE)
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.AUCTION_ENDED));

    const relist = (owner: TestUser, body: object) =>
      http()
        .post(`/api/v1/seller/auctions/${id}/relist`)
        .set(owner.auth)
        .send(body);

    await relist(bidders[0], { endsAt: inMinutes(30) }).expect(403);
    await relist(seller, { endsAt: inMinutes(-1) })
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.INVALID_AUCTION_SCHEDULE),
      );
    const relisted = await relist(seller, {
      endsAt: inMinutes(30),
      startPrice: 7_000,
    }).expect(200);
    expect(relisted.body).toMatchObject({
      status: 'ACTIVE',
      round: 2,
      startPrice: 7_000,
      currentPrice: 7_000,
      minNextBid: 7_000,
    });
    await relist(seller, { endsAt: inMinutes(30) })
      .expect(409)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION),
      );

    const listed = await http()
      .get('/api/v1/seller/auctions')
      .query({ status: 'ACTIVE' })
      .set(seller.auth)
      .expect(200);
    expect(
      listed.body.items.map((item: AuctionBody) => item.productId),
    ).toContain(id);

    await bid(bidders[0], id, 7_000).expect(201);
  });
});
