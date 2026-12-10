import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  DI_TOKEN,
  ERROR_CODE,
  PAYMENT_RULES,
  ROLE,
  THROTTLE_KEY_PREFIX,
  type Role,
} from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { PayoutsService } from '../../src/modules/payments-ledger/services/payouts.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, login, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'reviews.e2e.test';
const MARK = 'e2e-rev';
const WAIT = { timeout: 20_000, interval: 200 };
const PRICE = 2_500;

interface OrderBody {
  id: string;
  status: string;
  sellerOrders: {
    id: string;
    status: string;
    refundedAmount: number;
    items: { id: string; productId: string }[];
  }[];
}

describe('Reviews & disputes (e2e)', () => {
  let app: INestApplication<App>;
  let worker: TestingModule;
  let prisma: PrismaService;
  let redis: Redis;
  let seller: TestUser;
  let buyer: TestUser;
  let stranger: TestUser;
  let admin: TestUser;
  let categoryId: string;
  const http = () => request(app.getHttpServer());

  const cleanup = async () => {
    const users = { email: { endsWith: DOMAIN } };
    await prisma.dispute.deleteMany({ where: { openedBy: users } });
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

  const product = async (title: string) =>
    (
      await prisma.product.create({
        data: {
          sellerId: seller.id,
          categoryId,
          type: 'FIXED_PRICE',
          status: 'ACTIVE',
          title: `${MARK} ${title}`,
          description: 'fixture',
          price: PRICE,
          stock: 10,
        },
      })
    ).id;

  const orderOf = async (id: string) =>
    (await http().get(`/api/v1/orders/${id}`).set(buyer.auth).expect(200))
      .body as OrderBody;

  const buy = async (productId: string, quantity: number) => {
    await http()
      .put(`/api/v1/cart/items/${productId}`)
      .set(buyer.auth)
      .send({ quantity })
      .expect(200);
    const res = await http()
      .post('/api/v1/checkout')
      .set(buyer.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({})
      .expect(201);
    const id = (res.body as OrderBody).id;
    await vi.waitFor(
      async () => expect((await orderOf(id)).status).toBe('NEW'),
      WAIT,
    );
    return orderOf(id);
  };

  const advance = async (sellerOrderId: string, actions: string[]) => {
    for (const action of actions) {
      await http()
        .post(`/api/v1/seller/orders/${sellerOrderId}/${action}`)
        .set(seller.auth)
        .expect(200);
    }
  };

  const review = (author: TestUser, productId: string, body: object) =>
    http()
      .post(`/api/v1/products/${productId}/reviews`)
      .set(author.auth)
      .send(body);

  const openDispute = (author: TestUser, sellerOrderId: string) =>
    http()
      .post('/api/v1/disputes')
      .set(author.auth)
      .send({ sellerOrderId, reason: 'Arrived damaged' });

  const resolve = (id: string, body: object) =>
    http()
      .post(`/api/v1/admin/disputes/${id}/resolve`)
      .set(admin.auth)
      .send(body);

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
    buyer = await user('buyer', [ROLE.CUSTOMER]);
    stranger = await user('stranger', [ROLE.CUSTOMER]);
    admin = await user('admin', [ROLE.ADMIN]);
    categoryId = (
      await prisma.category.create({
        data: { name: 'Reviews e2e', slug: `${MARK}-cat` },
      })
    ).id;

    worker = await createTestWorker();
  });

  afterAll(async () => {
    await worker?.close();
    await cleanup();
    await app.close();
  });

  it('accepts reviews only from buyers with a completed order and updates the rating', async () => {
    const productId = await product('teapot');
    const order = await buy(productId, 1);
    const sellerOrderId = order.sellerOrders[0].id;

    await review(buyer, productId, { rating: 5 })
      .expect(403)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.REVIEW_NOT_ALLOWED),
      );
    await advance(sellerOrderId, ['process', 'ship', 'complete']);

    await review(stranger, productId, { rating: 1 })
      .expect(403)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.REVIEW_NOT_ALLOWED),
      );
    await review(buyer, productId, { rating: 6 }).expect(400);
    const created = await review(buyer, productId, {
      rating: 4,
      text: '  <b>Solid</b> teapot  ',
    }).expect(201);
    expect(created.body).toMatchObject({
      rating: 4,
      text: '<b>Solid</b> teapot',
      verifiedPurchase: true,
      author: { displayName: 'B***' },
    });
    await review(buyer, productId, { rating: 5 })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.REVIEW_EXISTS));

    await vi.waitFor(async () => {
      const page = await http().get(`/api/v1/products/${productId}`);
      expect(page.body.rating).toEqual({ average: 4, count: 1 });
    }, WAIT);

    const list = await http()
      .get(`/api/v1/products/${productId}/reviews`)
      .expect(200);
    expect(list.body.meta.total).toBe(1);
    expect(list.body.items[0]).not.toHaveProperty('authorId');
  });

  it('runs a dispute from opening to a partial and then a full refund', async () => {
    const productId = await product('cups');
    const order = await buy(productId, 2);
    const sellerOrderId = order.sellerOrders[0].id;
    const itemId = order.sellerOrders[0].items[0].id;

    await openDispute(buyer, sellerOrderId)
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.DISPUTE_NOT_ALLOWED),
      );
    await advance(sellerOrderId, ['process', 'ship', 'complete']);

    await openDispute(stranger, sellerOrderId).expect(404);
    const opened = await openDispute(buyer, sellerOrderId).expect(201);
    const disputeId = opened.body.id as string;
    expect(opened.body).toMatchObject({
      status: 'OPEN',
      orderId: order.id,
      sellerId: seller.id,
      customerId: buyer.id,
    });
    await openDispute(buyer, sellerOrderId)
      .expect(409)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.DISPUTE_ALREADY_OPEN),
      );

    await http()
      .get(`/api/v1/disputes/${disputeId}`)
      .set(stranger.auth)
      .expect(404);
    const sellerView = await http()
      .get('/api/v1/seller/disputes')
      .set(seller.auth)
      .expect(200);
    expect(sellerView.body.items.map((d: { id: string }) => d.id)).toContain(
      disputeId,
    );

    await prisma.sellerOrder.update({
      where: { id: sellerOrderId },
      data: {
        completedAt: new Date(Date.now() - PAYMENT_RULES.PAYOUT_HOLD_MS - 1),
      },
    });
    await worker.get(PayoutsService).settle();
    expect(await prisma.payout.count({ where: { sellerId: seller.id } })).toBe(
      0,
    );

    await http()
      .post(`/api/v1/admin/disputes/${disputeId}/review`)
      .set(admin.auth)
      .expect(200)
      .expect((res) => expect(res.body.status).toBe('UNDER_REVIEW'));
    await resolve(disputeId, {
      resolution: 'PARTIAL_REFUND',
      note: 'One cup broken',
    }).expect(400);
    const partial = await resolve(disputeId, {
      resolution: 'PARTIAL_REFUND',
      note: 'One cup broken',
      items: [{ itemId, quantity: 1 }],
    }).expect(200);
    expect(partial.body).toMatchObject({
      status: 'RESOLVED',
      resolution: 'PARTIAL_REFUND',
      refundAmount: PRICE,
    });
    await resolve(disputeId, { resolution: 'REJECTED', note: 'again' })
      .expect(409)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION),
      );

    const afterPartial = await orderOf(order.id);
    expect(afterPartial.sellerOrders[0]).toMatchObject({
      status: 'COMPLETED',
      refundedAmount: PRICE,
    });
    expect(
      await prisma.ledgerEntry.count({
        where: { sellerOrderId, type: 'REFUND' },
      }),
    ).toBe(1);

    await openDispute(buyer, sellerOrderId)
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.DISPUTE_NOT_ALLOWED),
      );
    await prisma.sellerOrder.update({
      where: { id: sellerOrderId },
      data: { completedAt: new Date(Date.now() - 86_400_000) },
    });
    const second = await openDispute(buyer, sellerOrderId).expect(201);
    const full = await resolve(second.body.id as string, {
      resolution: 'FULL_REFUND',
      note: 'Second cup broken too',
    }).expect(200);
    expect(full.body.refundAmount).toBe(PRICE);
    const refunded = await orderOf(order.id);
    expect(refunded.sellerOrders[0]).toMatchObject({
      status: 'REFUNDED',
      refundedAmount: PRICE * 2,
    });
    expect(refunded.status).toBe('REFUNDED');

    await worker.get(PayoutsService).settle();
    const payout = await prisma.payout.findFirst({
      where: { sellerId: seller.id },
    });
    expect(payout?.amount ?? 0n).toBe(0n);
  });

  it('lets admins list disputes but not decide their own', async () => {
    const productId = await product('plate');
    const order = await buy(productId, 1);
    await advance(order.sellerOrders[0].id, ['process', 'ship']);
    const opened = await openDispute(buyer, order.sellerOrders[0].id).expect(
      201,
    );

    const listed = await http()
      .get('/api/v1/admin/disputes')
      .query({ status: 'OPEN' })
      .set(admin.auth)
      .expect(200);
    expect(listed.body.items.map((d: { id: string }) => d.id)).toContain(
      opened.body.id,
    );
    await http().get('/api/v1/admin/disputes').set(buyer.auth).expect(403);

    await prisma.user.update({
      where: { id: seller.id },
      data: { roles: [ROLE.CUSTOMER, ROLE.SELLER, ROLE.ADMIN] },
    });
    await resetThrottle();
    const { auth } = await login(app, seller.email);
    await http()
      .post(`/api/v1/admin/disputes/${opened.body.id}/resolve`)
      .set(auth)
      .send({ resolution: 'REJECTED', note: 'Mine' })
      .expect(403)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.SELF_MODERATION_FORBIDDEN),
      );

    const rejected = await http()
      .post(`/api/v1/admin/disputes/${opened.body.id}/resolve`)
      .set(admin.auth)
      .send({ resolution: 'REJECTED', note: 'No evidence of damage' })
      .expect(200);
    expect(rejected.body).toMatchObject({
      status: 'RESOLVED',
      resolution: 'REJECTED',
      refundAmount: null,
    });
  });
});
