import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  DI_TOKEN,
  ERROR_CODE,
  ROLE,
  THROTTLE_KEY_PREFIX,
} from '../../src/common/constants/index.js';
import type { Env } from '../../src/config/env.schema.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { SellerOrderCompletionService } from '../../src/modules/orders/services/seller-order-completion.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const byText = (a: unknown, b: unknown) => String(a).localeCompare(String(b));

const DOMAIN = 'orders.e2e.test';
const MARK = 'e2e-or';

interface SellerOrderBody {
  id: string;
  sellerId: string;
  status: string;
  subtotal: number;
  commissionAmount: number;
  items: { productId: string; quantity: number; unitPrice: number }[];
}

interface OrderBody {
  id: string;
  status: string;
  totalAmount: number;
  refundedAmount: number;
  hasCancellations: boolean;
  sellerOrders: (SellerOrderBody & { seller: { id: string } })[];
}

describe('Cart, multi-vendor checkout & seller orders (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let commissionBps: number;
  let admin: TestUser;
  let alpha: TestUser;
  let beta: TestUser;
  let buyer: TestUser;
  let rival: TestUser;
  let categoryId: string;
  const ids: Record<string, string> = {};
  let order: OrderBody;
  const http = () => request(app.getHttpServer());
  const key = () => `e2e-${randomUUID()}`;

  const stockOf = async (productId: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
      .stock;

  const addToCart = (user: TestUser, productId: string, quantity: number) =>
    http()
      .put(`/api/v1/cart/items/${productId}`)
      .set(user.auth)
      .send({ quantity });

  const checkout = (user: TestUser, idempotencyKey = key(), body = {}) =>
    http()
      .post('/api/v1/checkout')
      .set(user.auth)
      .set('Idempotency-Key', idempotencyKey)
      .send(body);

  const cleanup = async () => {
    const users = { email: { endsWith: DOMAIN } };
    const orders = await prisma.order.findMany({
      where: { customer: users },
      select: { id: true },
    });
    const products = await prisma.product.findMany({
      where: { seller: { user: users } },
      select: { id: true },
    });
    await prisma.outboxEvent.deleteMany({
      where: {
        aggregateId: { in: [...orders, ...products].map((row) => row.id) },
      },
    });
    await prisma.dispute.deleteMany({ where: { openedBy: users } });
    await prisma.ledgerEntry.deleteMany({ where: { seller: { user: users } } });
    await prisma.payout.deleteMany({ where: { seller: { user: users } } });
    await prisma.order.deleteMany({ where: { customer: users } });
    await prisma.product.deleteMany({ where: { seller: { user: users } } });
    await prisma.category.deleteMany({ where: { slug: { startsWith: MARK } } });
    await prisma.user.deleteMany({ where: users });
  };

  const seller = async (name: string) => {
    const user = await createUser(app, prisma, `${name}@${DOMAIN}`, [
      ROLE.CUSTOMER,
      ROLE.SELLER,
    ]);
    await prisma.sellerProfile.create({
      data: {
        userId: user.id,
        storeName: `${MARK} ${name}`,
        status: 'APPROVED',
      },
    });
    return user;
  };

  const product = async (
    name: string,
    owner: TestUser,
    price: number,
    stock: number,
  ) => {
    ids[name] = (
      await prisma.product.create({
        data: {
          sellerId: owner.id,
          categoryId,
          type: 'FIXED_PRICE',
          status: 'ACTIVE',
          title: `${MARK} ${name}`,
          description: 'fixture',
          price,
          stock,
        },
      })
    ).id;
  };

  const resetLoginThrottle = async () => {
    const redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    const keys = await redis.keys(`${THROTTLE_KEY_PREFIX}:*`);
    if (keys.length > 0) await redis.del(...keys);
  };

  const markPaid = async (orderId: string) => {
    await prisma.sellerOrder.updateMany({
      where: { orderId },
      data: { status: 'NEW' },
    });
    await prisma.order.update({
      where: { id: orderId },
      data: { status: 'NEW' },
    });
  };

  const subOrderOf = (owner: TestUser) =>
    order.sellerOrders.find((so) => so.seller.id === owner.id)!;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    commissionBps = app
      .get(ConfigService<Env, true>)
      .get('PLATFORM_COMMISSION_BPS', { infer: true });
    await cleanup();
    await resetLoginThrottle();

    admin = await createUser(app, prisma, `admin@${DOMAIN}`, [ROLE.ADMIN]);
    alpha = await seller('alpha');
    beta = await seller('beta');
    buyer = await createUser(app, prisma, `buyer@${DOMAIN}`, [ROLE.CUSTOMER]);
    rival = await createUser(app, prisma, `rival@${DOMAIN}`, [ROLE.CUSTOMER]);
    categoryId = (
      await prisma.category.create({
        data: { name: 'Orders e2e', slug: `${MARK}-cat` },
      })
    ).id;

    await product('lamp', alpha, 10_000, 5);
    await product('bulb', alpha, 2_550, 3);
    await product('chair', beta, 40_001, 2);
    ids.auction = (
      await prisma.product.create({
        data: {
          sellerId: beta.id,
          categoryId,
          type: 'AUCTION',
          status: 'ACTIVE',
          title: `${MARK} auction`,
          description: 'fixture',
          stock: 1,
          auction: {
            create: {
              startPrice: 1_000,
              bidStep: 100,
              currentPrice: 1_000,
              startsAt: new Date(),
              endsAt: new Date(Date.now() + 3_600_000),
            },
          },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  describe('cart', () => {
    it('groups items of different sellers', async () => {
      await addToCart(buyer, ids.lamp, 1).expect(200);
      await addToCart(buyer, ids.lamp, 2).expect(200);
      await addToCart(buyer, ids.bulb, 1).expect(200);
      const res = await addToCart(buyer, ids.chair, 1).expect(200);

      expect(res.body).toMatchObject({
        itemsCount: 3,
        total: 2 * 10_000 + 2_550 + 40_001,
        checkoutReady: true,
      });
      const groups = res.body.sellers as {
        sellerId: string;
        subtotal: number;
      }[];
      expect(groups.map((g) => [g.sellerId, g.subtotal])).toEqual([
        [alpha.id, 22_550],
        [beta.id, 40_001],
      ]);
      expect(
        await prisma.outboxEvent.count({
          where: {
            eventType: 'cart.created',
            payload: { path: ['userId'], equals: buyer.id },
          },
        }),
      ).toBe(1);
    });

    it('rejects own products, auction lots, missing products and excess quantity', async () => {
      expect((await addToCart(alpha, ids.lamp, 1).expect(422)).body.code).toBe(
        ERROR_CODE.CANNOT_BUY_OWN_PRODUCT,
      );
      expect(
        (await addToCart(rival, ids.auction, 1).expect(422)).body.code,
      ).toBe(ERROR_CODE.PRODUCT_TYPE_MISMATCH);
      expect(
        (await addToCart(rival, ids.chair, 3).expect(409)).body,
      ).toMatchObject({
        code: ERROR_CODE.OUT_OF_STOCK,
        details: { available: 2 },
      });
      await addToCart(rival, randomUUID(), 1).expect(404);
      await addToCart(rival, ids.lamp, 0).expect(400);
      await http().get('/api/v1/cart').set(admin.auth).expect(403);
    });
  });

  describe('checkout', () => {
    it('requires an Idempotency-Key', async () => {
      const res = await http()
        .post('/api/v1/checkout')
        .set(buyer.auth)
        .send({})
        .expect(400);
      expect(res.body.code).toBe(ERROR_CODE.IDEMPOTENCY_KEY_REQUIRED);
      await checkout(buyer, 'short').expect(400);
    });

    it('rejects a stale expected total without touching stock', async () => {
      const res = await checkout(buyer, key(), { expectedTotal: 1 }).expect(
        409,
      );
      expect(res.body).toMatchObject({
        code: ERROR_CODE.PRICE_CHANGED,
        details: { actualTotal: 62_551 },
      });
      expect(await stockOf(ids.lamp)).toBe(5);
    });

    it('splits one checkout into seller orders and decrements every stock', async () => {
      const idempotencyKey = key();
      const res = await checkout(buyer, idempotencyKey, {
        expectedTotal: 62_551,
      }).expect(201);
      order = res.body as OrderBody;

      expect(order).toMatchObject({
        status: 'PENDING_PAYMENT',
        totalAmount: 62_551,
      });
      expect(order.sellerOrders).toHaveLength(2);
      const commission = (amount: number) =>
        Math.floor((amount * commissionBps + 5_000) / 10_000);
      expect(subOrderOf(alpha)).toMatchObject({
        status: 'PENDING_PAYMENT',
        subtotal: 22_550,
      });
      expect(subOrderOf(beta).subtotal).toBe(40_001);

      const stored = await prisma.sellerOrder.findMany({
        where: { orderId: order.id },
        orderBy: { subtotal: 'asc' },
      });
      expect(
        stored.map((so) => [so.commissionBps, so.commissionAmount]),
      ).toEqual([
        [commissionBps, commission(22_550)],
        [commissionBps, commission(40_001)],
      ]);

      expect([
        await stockOf(ids.lamp),
        await stockOf(ids.bulb),
        await stockOf(ids.chair),
      ]).toEqual([3, 2, 1]);
      expect(
        (await http().get('/api/v1/cart').set(buyer.auth)).body.itemsCount,
      ).toBe(0);

      const events = await prisma.outboxEvent.findMany({
        where: {
          aggregateId: { in: [order.id, ids.lamp, ids.bulb, ids.chair] },
        },
      });
      expect(events.filter((e) => e.eventType === 'order.placed')).toHaveLength(
        1,
      );
      expect(
        events.filter((e) => e.eventType === 'product.stock_changed').length,
      ).toBeGreaterThanOrEqual(3);

      const replay = await checkout(buyer, idempotencyKey, {
        expectedTotal: 62_551,
      }).expect(201);
      expect(replay.body.id).toBe(order.id);
      expect(await stockOf(ids.lamp)).toBe(3);
      expect(
        await prisma.order.count({ where: { customerId: buyer.id } }),
      ).toBe(1);

      const reused = await checkout(buyer, idempotencyKey, {
        expectedTotal: 5,
      }).expect(422);
      expect(reused.body.code).toBe(ERROR_CODE.IDEMPOTENCY_KEY_REUSED);
    });

    it('rolls back the whole checkout when one seller is out of stock', async () => {
      await addToCart(rival, ids.lamp, 1).expect(200);
      await addToCart(rival, ids.chair, 1).expect(200);
      await prisma.product.update({
        where: { id: ids.chair },
        data: { stock: 0 },
      });

      const res = await checkout(rival).expect(409);
      expect(res.body).toMatchObject({
        code: ERROR_CODE.OUT_OF_STOCK,
        details: {
          items: [{ productId: ids.chair, requested: 1, available: 0 }],
        },
      });
      expect(await stockOf(ids.lamp)).toBe(3);
      expect(
        await prisma.order.count({ where: { customerId: rival.id } }),
      ).toBe(0);
      expect(
        (await http().get('/api/v1/cart').set(rival.auth)).body.itemsCount,
      ).toBe(2);

      await prisma.product.update({
        where: { id: ids.chair },
        data: { stock: 1 },
      });
      await http().delete('/api/v1/cart').set(rival.auth).expect(204);
    });

    it('never oversells under concurrent checkouts', async () => {
      await product('limited', alpha, 1_000, 3);
      const shoppers: TestUser[] = [];
      for (let i = 0; i < 6; i++) {
        await resetLoginThrottle();
        shoppers.push(
          await createUser(app, prisma, `shopper${i}@${DOMAIN}`, [
            ROLE.CUSTOMER,
          ]),
        );
      }
      for (const shopper of shoppers)
        await addToCart(shopper, ids.limited, 1).expect(200);

      const results = await Promise.all(shoppers.map((s) => checkout(s)));
      const statuses = results.map((r) => r.status).sort((a, b) => a - b);

      expect(statuses).toEqual([201, 201, 201, 409, 409, 409]);
      expect(await stockOf(ids.limited)).toBe(0);
      const sold = await prisma.sellerOrderItem.aggregate({
        where: { productId: ids.limited },
        _sum: { quantity: true },
      });
      expect(sold._sum.quantity).toBe(3);
    });
  });

  describe('orders & seller orders', () => {
    it('hides other customers orders', async () => {
      await http()
        .get(`/api/v1/orders/${order.id}`)
        .set(buyer.auth)
        .expect(200);
      await http()
        .get(`/api/v1/orders/${order.id}`)
        .set(rival.auth)
        .expect(404);
      const mine = await http()
        .get('/api/v1/orders')
        .set(buyer.auth)
        .expect(200);
      expect(mine.body.items.map((o: OrderBody) => o.id)).toEqual([order.id]);
      await http().get('/api/v1/admin/orders').set(buyer.auth).expect(403);

      const asAdmin = await http()
        .get(`/api/v1/admin/orders/${order.id}`)
        .set(admin.auth)
        .expect(200);
      expect(asAdmin.body.commissionTotal).toBe(
        asAdmin.body.sellerOrders.reduce(
          (sum: number, so: SellerOrderBody) => sum + so.commissionAmount,
          0,
        ),
      );
    });

    it('shows sellers only their own paid sub-orders', async () => {
      const unpaid = subOrderOf(alpha).id;
      await http()
        .get(`/api/v1/seller/orders/${unpaid}`)
        .set(alpha.auth)
        .expect(404);

      await markPaid(order.id);
      const list = await http()
        .get('/api/v1/seller/orders')
        .set(alpha.auth)
        .expect(200);
      const visible = list.body.items as SellerOrderBody[];
      expect(visible.map((so) => so.id)).toContain(unpaid);
      expect(visible.every((so) => so.sellerId === alpha.id)).toBe(true);

      await http()
        .get(`/api/v1/seller/orders/${unpaid}`)
        .set(alpha.auth)
        .expect(200);
      await http()
        .get(`/api/v1/seller/orders/${unpaid}`)
        .set(beta.auth)
        .expect(404);
      await http()
        .post(`/api/v1/seller/orders/${unpaid}/process`)
        .set(beta.auth)
        .expect(404);
    });

    it('moves each sub-order independently and aggregates the parent status', async () => {
      const alphaOrder = subOrderOf(alpha).id;
      const betaOrder = subOrderOf(beta).id;
      const parent = async () =>
        (await http().get(`/api/v1/orders/${order.id}`).set(buyer.auth))
          .body as OrderBody;

      await http()
        .post(`/api/v1/seller/orders/${alphaOrder}/ship`)
        .set(alpha.auth)
        .expect(409);
      await http()
        .post(`/api/v1/seller/orders/${alphaOrder}/process`)
        .set(alpha.auth)
        .expect(200);
      expect((await parent()).status).toBe('PROCESSING');

      await http()
        .post(`/api/v1/seller/orders/${alphaOrder}/ship`)
        .set(alpha.auth)
        .expect(200);
      expect((await parent()).status).toBe('PARTIALLY_SHIPPED');

      await http()
        .post(`/api/v1/seller/orders/${alphaOrder}/cancel`)
        .set(alpha.auth)
        .send({ reason: 'too late' })
        .expect(409);

      const chairStock = await stockOf(ids.chair);
      const cancelled = await http()
        .post(`/api/v1/seller/orders/${betaOrder}/cancel`)
        .set(beta.auth)
        .send({ reason: 'Chair turned out to be damaged' })
        .expect(200);
      expect(cancelled.body).toMatchObject({
        status: 'CANCELLED',
        commissionAmount: 0,
        refundedAmount: 40_001,
        netAmount: 0,
        cancelReason: 'Chair turned out to be damaged',
      });
      expect(await stockOf(ids.chair)).toBe(chairStock + 1);

      const afterCancel = await parent();
      expect(afterCancel).toMatchObject({
        status: 'SHIPPED',
        hasCancellations: true,
        refundedAmount: 40_001,
      });
      const ledger = await prisma.ledgerEntry.findMany({
        where: { sellerOrderId: betaOrder },
      });
      expect(
        ledger.map((e) => [e.type, Number(e.amount)]).sort(byText),
      ).toEqual(
        [
          [
            'COMMISSION_REVERSAL',
            Math.floor((40_001 * commissionBps + 5_000) / 10_000),
          ],
          ['REFUND', -40_001],
        ].sort(byText),
      );
      expect(
        afterCancel.sellerOrders.find((so) => so.id === alphaOrder)?.status,
      ).toBe('SHIPPED');

      await http()
        .post(`/api/v1/seller/orders/${alphaOrder}/complete`)
        .set(alpha.auth)
        .expect(200);
      expect((await parent()).status).toBe('COMPLETED');
      await http()
        .post(`/api/v1/seller/orders/${alphaOrder}/complete`)
        .set(alpha.auth)
        .expect(409);

      const events = await prisma.outboxEvent.findMany({
        where: {
          eventType: 'seller_order.status_changed',
          aggregateId: { in: [alphaOrder, betaOrder] },
        },
      });
      expect(events).toHaveLength(4);
    });

    it('serialises concurrent transitions of the same sub-order', async () => {
      const res = await checkout(rival).expect(422);
      expect(res.body.code).toBe(ERROR_CODE.CART_EMPTY);

      await addToCart(rival, ids.bulb, 1).expect(200);
      const placed = (await checkout(rival).expect(201)).body as OrderBody;
      await markPaid(placed.id);
      const target = placed.sellerOrders[0].id;

      const results = await Promise.all(
        Array.from({ length: 4 }, () =>
          http()
            .post(`/api/v1/seller/orders/${target}/process`)
            .set(alpha.auth),
        ),
      );
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 409, 409, 409,
      ]);
      const row = await prisma.sellerOrder.findUniqueOrThrow({
        where: { id: target },
      });
      expect(row).toMatchObject({ status: 'PROCESSING', version: 2 });
    });
  });

  describe('receipt confirmation & auto-completion', () => {
    const DAY = 86_400_000;
    let receipt: OrderBody;

    const subOf = (body: OrderBody, owner: TestUser) =>
      body.sellerOrders.find((so) => so.seller.id === owner.id)! as
        | (SellerOrderBody & {
            seller: { id: string };
            autoCompleteAt: string | null;
            shippedAt: string | null;
          })
        | undefined;

    const confirm = (user: TestUser, orderId: string, sellerOrderId: string) =>
      http()
        .post(
          `/api/v1/orders/${orderId}/seller-orders/${sellerOrderId}/confirm-receipt`,
        )
        .set(user.auth);

    const ship = async (owner: TestUser, sellerOrderId: string) => {
      for (const action of ['process', 'ship']) {
        await http()
          .post(`/api/v1/seller/orders/${sellerOrderId}/${action}`)
          .set(owner.auth)
          .expect(200);
      }
    };

    const current = async () =>
      (
        await http()
          .get(`/api/v1/orders/${receipt.id}`)
          .set(rival.auth)
          .expect(200)
      ).body as OrderBody;

    const completionsOf = (sellerOrderId: string) =>
      prisma.outboxEvent.findMany({
        where: {
          eventType: 'seller_order.status_changed',
          aggregateId: sellerOrderId,
          payload: { path: ['to'], equals: 'COMPLETED' },
        },
      });

    beforeAll(async () => {
      await product('mug', alpha, 1_500, 10);
      await product('vase', beta, 3_000, 10);
      await addToCart(rival, ids.mug, 1).expect(200);
      await addToCart(rival, ids.vase, 1).expect(200);
      receipt = (await checkout(rival).expect(201)).body as OrderBody;
      await markPaid(receipt.id);
    });

    it('lets the buyer confirm receipt of a shipped sub-order only', async () => {
      const mug = subOf(receipt, alpha)!;
      const vase = subOf(receipt, beta)!;

      const early = await confirm(rival, receipt.id, mug.id).expect(409);
      expect(early.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION);

      await ship(alpha, mug.id);
      await ship(beta, vase.id);
      const shipped = subOf(await current(), alpha)!;
      expect(
        new Date(shipped.autoCompleteAt!).getTime() -
          new Date(shipped.shippedAt!).getTime(),
      ).toBe(14 * DAY);

      await confirm(buyer, receipt.id, mug.id).expect(404);
      await confirm(rival, randomUUID(), mug.id).expect(404);
      await confirm(alpha, receipt.id, mug.id).expect(404);
      await confirm(admin, receipt.id, mug.id).expect(403);

      const confirmed = (await confirm(rival, receipt.id, mug.id).expect(200))
        .body as OrderBody;
      expect(subOf(confirmed, alpha)).toMatchObject({
        status: 'COMPLETED',
        autoCompleteAt: null,
      });
      expect(confirmed.status).toBe('SHIPPED');

      const again = await confirm(rival, receipt.id, mug.id).expect(409);
      expect(again.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION);

      const events = await completionsOf(mug.id);
      expect(events).toHaveLength(1);
      expect(events[0].payload).toMatchObject({
        completedBy: 'customer',
        customerId: rival.id,
        orderStatus: 'SHIPPED',
      });
    });

    it('auto-completes an overdue sub-order unless a dispute is open', async () => {
      const vase = subOf(receipt, beta)!;
      const completion = app.get(SellerOrderCompletionService);

      await http()
        .post('/api/v1/disputes')
        .set(rival.auth)
        .send({ sellerOrderId: vase.id, reason: 'The vase never arrived' })
        .expect(201);
      await prisma.sellerOrder.update({
        where: { id: vase.id },
        data: { shippedAt: new Date(Date.now() - 15 * DAY) },
      });

      await expect(completion.completeOverdue()).resolves.toBe(0);
      expect(subOf(await current(), beta)!.status).toBe('SHIPPED');

      await prisma.dispute.updateMany({
        where: { sellerOrderId: vase.id },
        data: { status: 'RESOLVED', resolution: 'REJECTED' },
      });
      await completion.completeOverdue();

      const after = await current();
      expect(subOf(after, beta)!.status).toBe('COMPLETED');
      expect(after.status).toBe('COMPLETED');
      const events = await completionsOf(vase.id);
      expect(events).toHaveLength(1);
      expect(events[0].payload).toMatchObject({ completedBy: 'auto' });

      await completion.completeOverdue();
      expect(await completionsOf(vase.id)).toHaveLength(1);
    });
  });

  it('drops a deleted product from every cart through the worker', async () => {
    await addToCart(rival, ids.lamp, 1).expect(200);
    await http()
      .delete(`/api/v1/seller/products/${ids.lamp}`)
      .set(alpha.auth)
      .expect(204);

    const view = await http().get('/api/v1/cart').set(rival.auth).expect(200);
    expect(view.body.checkoutReady).toBe(false);
    expect(view.body.sellers[0].items[0].problem).toBe('UNAVAILABLE');
    expect((await checkout(rival).expect(409)).body.code).toBe(
      ERROR_CODE.PRODUCT_UNAVAILABLE,
    );

    let worker: TestingModule | undefined;
    try {
      worker = await createTestWorker();
      await vi.waitFor(
        async () =>
          expect(
            await prisma.cartItem.count({ where: { productId: ids.lamp } }),
          ).toBe(0),
        { timeout: 15_000, interval: 250 },
      );
    } finally {
      await worker?.close();
    }
  });
});
