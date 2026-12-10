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
  ORDER_PAYMENT_RECONCILE,
  PAYMENT_RULES,
  ROLE,
  THROTTLE_KEY_PREFIX,
} from '../../src/common/constants/index.js';
import type { DomainEvent } from '../../src/common/types/domain-event.interface.js';
import type { Env } from '../../src/config/env.schema.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import type { PaymentGateway } from '../../src/infrastructure/payment-gateway/payment-gateway.port.js';
import { OrderPaymentHandler } from '../../src/modules/orders/handlers/order-payment.handler.js';
import { OrderPaymentReconciler } from '../../src/modules/orders/services/order-payment-reconciler.service.js';
import { LedgerSaleHandler } from '../../src/modules/payments-ledger/handlers/ledger-sale.handler.js';
import { PaymentsService } from '../../src/modules/payments-ledger/services/payments.service.js';
import { PayoutsService } from '../../src/modules/payments-ledger/services/payouts.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const byText = (a: unknown, b: unknown) => String(a).localeCompare(String(b));

const DOMAIN = 'payments.e2e.test';
const MARK = 'e2e-pay';
const WAIT = { timeout: 20_000, interval: 200 };

interface SellerOrderBody {
  id: string;
  status: string;
  subtotal: number;
  refundedAmount: number;
  commissionAmount: number;
  netAmount: number;
  items: {
    id: string;
    productId: string;
    quantity: number;
    refundedQuantity: number;
  }[];
}

interface OrderBody {
  id: string;
  status: string;
  refundedAmount: number;
  sellerOrders: { id: string; status: string; seller: { id: string } }[];
}

describe('Payments saga, ledger, refunds & payouts (e2e)', () => {
  let app: INestApplication<App>;
  let worker: TestingModule;
  let prisma: PrismaService;
  let gateway: PaymentGateway;
  let alpha: TestUser;
  let beta: TestUser;
  let buyer: TestUser;
  let categoryId: string;
  let commissionBps: number;
  const ids: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const commission = (amount: number) =>
    Math.floor((amount * commissionBps + 5_000) / 10_000);

  const cleanup = async () => {
    const users = { email: { endsWith: DOMAIN } };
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

  const stockOf = async (productId: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
      .stock;

  const buy = async (lines: [string, number][]) => {
    for (const [name, quantity] of lines) {
      await http()
        .put(`/api/v1/cart/items/${ids[name]}`)
        .set(buyer.auth)
        .send({ quantity })
        .expect(200);
    }
    const res = await http()
      .post('/api/v1/checkout')
      .set(buyer.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({})
      .expect(201);
    return res.body as OrderBody;
  };

  const cartLines = async () =>
    (
      (await http().get('/api/v1/cart').set(buyer.auth).expect(200)).body as {
        sellers: { items: { productId: string; quantity: number }[] }[];
      }
    ).sellers
      .flatMap((group) => group.items)
      .map((item) => [item.productId, item.quantity] as const)
      .sort(byText);

  const waitForRestoredCart = async (lines: [string, number][]) => {
    await vi.waitFor(
      async () =>
        expect(await cartLines()).toEqual(
          lines.map(([name, quantity]) => [ids[name], quantity]).sort(byText),
        ),
      WAIT,
    );
    await http().delete('/api/v1/cart').set(buyer.auth).expect(204);
  };

  const orderOf = async (id: string) =>
    (await http().get(`/api/v1/orders/${id}`).set(buyer.auth).expect(200))
      .body as OrderBody;

  const waitForStatus = (id: string, status: string) =>
    vi.waitFor(
      async () => expect((await orderOf(id)).status).toBe(status),
      WAIT,
    );

  const ledgerOf = async (sellerOrderId: string) =>
    (await prisma.ledgerEntry.findMany({ where: { sellerOrderId } }))
      .map((e) => [e.type, Number(e.amount)] as const)
      .sort(byText);

  const subOrder = (order: OrderBody, owner: TestUser) =>
    order.sellerOrders.find((so) => so.seller.id === owner.id)!.id;

  const sellerAction = (owner: TestUser, id: string, action: string) =>
    http().post(`/api/v1/seller/orders/${id}/${action}`).set(owner.auth);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanup();
    const redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    const throttled = await redis.keys(`${THROTTLE_KEY_PREFIX}:*`);
    if (throttled.length > 0) await redis.del(...throttled);

    alpha = await seller('alpha');
    beta = await seller('beta');
    buyer = await createUser(app, prisma, `buyer@${DOMAIN}`, [ROLE.CUSTOMER]);
    categoryId = (
      await prisma.category.create({
        data: { name: 'Payments e2e', slug: `${MARK}-cat` },
      })
    ).id;
    await product('kettle', alpha, 3_000, 10);
    await product('mug', alpha, 500, 10);
    await product('rug', beta, 12_345, 5);

    worker = await createTestWorker();
    gateway = worker.get<PaymentGateway>(DI_TOKEN.PAYMENT_GATEWAY);
    commissionBps = app
      .get(ConfigService<Env, true>)
      .get('PLATFORM_COMMISSION_BPS', { infer: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await worker?.close();
    await cleanup();
    await app.close();
  });

  it('captures the payment, releases seller orders and books the sale', async () => {
    const order = await buy([
      ['kettle', 2],
      ['mug', 1],
      ['rug', 1],
    ]);
    expect(order.status).toBe('PENDING_PAYMENT');

    await waitForStatus(order.id, 'NEW');
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { orderId: order.id },
    });
    expect(payment).toMatchObject({ status: 'CAPTURED', amount: 18_845 });
    expect(payment.providerRef).toMatch(/^mock_ch_/);

    const alphaOrder = subOrder(order, alpha);
    await vi.waitFor(
      async () =>
        expect(await ledgerOf(alphaOrder)).toEqual(
          [
            ['COMMISSION', -commission(6_500)],
            ['SALE', 500],
            ['SALE', 6_000],
          ].sort(byText),
        ),
      WAIT,
    );

    const visible = await http()
      .get('/api/v1/seller/orders')
      .set(alpha.auth)
      .expect(200);
    expect(visible.body.items.map((so: SellerOrderBody) => so.id)).toContain(
      alphaOrder,
    );

    await vi.waitFor(async () => {
      const balance = await http()
        .get('/api/v1/seller/finance/balance')
        .set(beta.auth)
        .expect(200);
      expect(balance.body).toMatchObject({
        grossSales: 12_345,
        commission: commission(12_345),
        balance: 12_345 - commission(12_345),
        availableForPayout: 0,
      });
    }, WAIT);
    ids.paidOrder = order.id;
  });

  it('ignores a redelivered seller_order.created event', async () => {
    const alphaOrder = subOrder(await orderOf(ids.paidOrder), alpha);
    const row = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: alphaOrder, eventType: 'seller_order.created' },
    });
    const event = {
      id: row.id,
      type: row.eventType,
      aggregateType: row.aggregateType,
      aggregateId: row.aggregateId,
      aggregateVersion: row.aggregateVersion,
      payload: row.payload,
      correlationId: row.correlationId,
      occurredAt: row.createdAt.toISOString(),
    } as DomainEvent;
    const handler = worker.get(LedgerSaleHandler);
    const before = await prisma.ledgerEntry.count({
      where: { sellerOrderId: alphaOrder },
    });

    await handler.handle(event as never);
    await handler.handle(event as never);

    expect(
      await prisma.ledgerEntry.count({ where: { sellerOrderId: alphaOrder } }),
    ).toBe(before);
  });

  it('cancels and restocks the whole order when the payment is declined', async () => {
    vi.spyOn(gateway, 'charge').mockResolvedValue({
      status: 'declined',
      reason: 'insufficient_funds',
    });
    const kettle = await stockOf(ids.kettle);
    const rug = await stockOf(ids.rug);

    const order = await buy([
      ['kettle', 1],
      ['rug', 2],
    ]);
    expect(await stockOf(ids.rug)).toBe(rug - 2);

    await waitForStatus(order.id, 'PAYMENT_FAILED');
    const settled = await orderOf(order.id);
    expect(settled.sellerOrders.every((so) => so.status === 'CANCELLED')).toBe(
      true,
    );
    await vi.waitFor(async () => {
      expect(await stockOf(ids.kettle)).toBe(kettle);
      expect(await stockOf(ids.rug)).toBe(rug);
    }, WAIT);
    expect(
      await prisma.payment.findUniqueOrThrow({ where: { orderId: order.id } }),
    ).toMatchObject({
      status: 'FAILED',
      failureReason: 'declined: insufficient_funds',
    });
    await waitForRestoredCart([
      ['kettle', 1],
      ['rug', 2],
    ]);
  });

  it('expires payments stuck while the gateway is down', async () => {
    const charge = vi
      .spyOn(gateway, 'charge')
      .mockRejectedValue(new Error('gateway down'));
    const mug = await stockOf(ids.mug);
    const order = await buy([['mug', 3]]);
    await vi.waitFor(() => expect(charge).toHaveBeenCalled(), WAIT);

    const expired = await worker
      .get(PaymentsService)
      .expireStale(
        new Date(Date.now() + PAYMENT_RULES.PENDING_TIMEOUT_MS + 60_000),
      );
    expect(expired).toBeGreaterThanOrEqual(1);
    charge.mockRestore();

    await waitForStatus(order.id, 'PAYMENT_FAILED');
    await vi.waitFor(
      async () => expect(await stockOf(ids.mug)).toBe(mug),
      WAIT,
    );
    expect(
      await prisma.payment.findUniqueOrThrow({ where: { orderId: order.id } }),
    ).toMatchObject({ status: 'FAILED', failureReason: 'payment_timeout' });
    await waitForRestoredCart([['mug', 3]]);
  });

  it('reconciles an order whose payment.captured event never got through', async () => {
    const lost = vi
      .spyOn(worker.get(OrderPaymentHandler), 'handle')
      .mockRejectedValue(new Error('orders queue down'));
    const order = await buy([['mug', 1]]);

    await vi.waitFor(async () => {
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { orderId: order.id },
      });
      expect(payment.status).toBe('CAPTURED');
      expect(lost).toHaveBeenCalled();
    }, WAIT);
    expect((await orderOf(order.id)).status).toBe('PENDING_PAYMENT');

    const reconciler = worker.get(OrderPaymentReconciler);
    expect(await reconciler.reconcile()).toEqual({ paid: 0, failed: 0 });
    expect(
      await reconciler.reconcile(
        new Date(Date.now() + ORDER_PAYMENT_RECONCILE.GRACE_MS + 1_000),
      ),
    ).toEqual({ paid: 1, failed: 0 });

    const settled = await orderOf(order.id);
    expect(settled.status).toBe('NEW');
    expect(settled.sellerOrders.every((so) => so.status === 'NEW')).toBe(true);
    await vi.waitFor(
      async () =>
        expect(await ledgerOf(subOrder(settled, alpha))).toEqual(
          [
            ['COMMISSION', -commission(500)],
            ['SALE', 500],
          ].sort(byText),
        ),
      WAIT,
    );
  });

  it('refunds single items with recalculated commission and an idempotent key', async () => {
    const refund = vi.spyOn(gateway, 'refund');
    const alphaOrderId = subOrder(await orderOf(ids.paidOrder), alpha);
    await sellerAction(alpha, alphaOrderId, 'process').expect(200);
    await sellerAction(alpha, alphaOrderId, 'ship').expect(200);
    const shipped = (
      await http().get(`/api/v1/seller/orders/${alphaOrderId}`).set(alpha.auth)
    ).body as SellerOrderBody;
    const kettleItem = shipped.items.find((i) => i.productId === ids.kettle)!;
    const mugItem = shipped.items.find((i) => i.productId === ids.mug)!;
    const kettleStock = await stockOf(ids.kettle);
    const key = `e2e-${randomUUID()}`;
    const body = {
      items: [{ itemId: kettleItem.id, quantity: 1 }],
      reason: 'Arrived broken',
    };

    const first = await http()
      .post(`/api/v1/seller/orders/${alphaOrderId}/refunds`)
      .set(alpha.auth)
      .set('Idempotency-Key', key)
      .send(body)
      .expect(200);
    expect(first.body).toMatchObject({
      status: 'SHIPPED',
      refundedAmount: 3_000,
      commissionAmount: commission(3_500),
      netAmount: 3_500 - commission(3_500),
    });
    expect(await stockOf(ids.kettle)).toBe(kettleStock);

    const replay = await http()
      .post(`/api/v1/seller/orders/${alphaOrderId}/refunds`)
      .set(alpha.auth)
      .set('Idempotency-Key', key)
      .send(body)
      .expect(200);
    expect(replay.body.refundedAmount).toBe(3_000);
    expect(
      (await ledgerOf(alphaOrderId)).filter(([type]) => type === 'REFUND'),
    ).toEqual([['REFUND', -3_000]]);

    const tooMany = await http()
      .post(`/api/v1/seller/orders/${alphaOrderId}/refunds`)
      .set(alpha.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({ items: [{ itemId: kettleItem.id, quantity: 2 }], reason: 'x' })
      .expect(422);
    expect(tooMany.body.code).toBe(ERROR_CODE.REFUND_EXCEEDS_QUANTITY);

    const rest = await http()
      .post(`/api/v1/seller/orders/${alphaOrderId}/refunds`)
      .set(alpha.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({
        items: [
          { itemId: kettleItem.id, quantity: 1 },
          { itemId: mugItem.id, quantity: 1 },
        ],
        reason: 'Returned',
        restock: true,
      })
      .expect(200);
    expect(rest.body).toMatchObject({
      status: 'REFUNDED',
      refundedAmount: 6_500,
      commissionAmount: 0,
    });
    expect(await stockOf(ids.kettle)).toBe(kettleStock + 1);

    const ledger = await prisma.ledgerEntry.aggregate({
      where: { sellerOrderId: alphaOrderId },
      _sum: { amount: true },
    });
    expect(ledger._sum.amount).toBe(0n);
    expect((await orderOf(ids.paidOrder)).refundedAmount).toBe(6_500);

    await vi.waitFor(() => {
      const amounts = refund.mock.calls
        .map(([req]) => req.amount)
        .sort((a, b) => a - b);
      expect(amounts).toEqual([3_000, 3_500]);
    }, WAIT);
  });

  it('pays sellers out only after the hold period', async () => {
    const betaOrderId = subOrder(await orderOf(ids.paidOrder), beta);
    for (const action of ['process', 'ship', 'complete']) {
      await sellerAction(beta, betaOrderId, action).expect(200);
    }
    expect((await orderOf(ids.paidOrder)).status).toBe('COMPLETED');
    const payouts = worker.get(PayoutsService);
    const net = 12_345 - commission(12_345);

    expect(await payouts.settle()).toBe(0);
    const later = new Date(Date.now() + PAYMENT_RULES.PAYOUT_HOLD_MS + 60_000);
    expect(await payouts.settle(later)).toBeGreaterThanOrEqual(1);
    expect(await payouts.settle(later)).toBe(0);

    const history = await http()
      .get('/api/v1/seller/finance/payouts')
      .set(beta.auth)
      .expect(200);
    expect(history.body.items).toEqual([
      expect.objectContaining({ amount: net, status: 'PAID' }),
    ]);
    const balance = await http()
      .get('/api/v1/seller/finance/balance')
      .set(beta.auth)
      .expect(200);
    expect(balance.body).toMatchObject({
      balance: 0,
      paidOut: net,
      availableForPayout: 0,
    });
    await http()
      .get('/api/v1/seller/finance/balance')
      .set(buyer.auth)
      .expect(403);
  });
});
