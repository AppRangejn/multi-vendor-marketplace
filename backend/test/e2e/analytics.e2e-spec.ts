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
  type Role,
} from '../../src/common/constants/index.js';
import type { DomainEvent } from '../../src/common/types/domain-event.interface.js';
import type { Env } from '../../src/config/env.schema.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { AnalyticsProjectionHandler } from '../../src/modules/analytics/handlers/analytics-projection.handler.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'analytics.e2e.test';
const MARK = 'e2e-ana';
const WAIT = { timeout: 20_000, interval: 200 };

interface SalesBody {
  ordersCount: number;
  unitsSold: number;
  grossAmount: number;
  refundedAmount: number;
  netAmount: number;
  commissionAmount: number;
}

interface SummaryBody {
  sales: SalesBody;
  platformRevenue: number;
  funnel: { cartsCreated: number; ordersPlaced: number; ordersPaid: number };
}

interface OrderBody {
  id: string;
  status: string;
  sellerOrders: {
    id: string;
    seller: { id: string };
    items: { id: string; productId: string }[];
  }[];
}

describe('Analytics read models & export (e2e)', () => {
  let app: INestApplication<App>;
  let worker: TestingModule;
  let prisma: PrismaService;
  let redis: Redis;
  let alpha: TestUser;
  let beta: TestUser;
  let buyer: TestUser;
  let admin: TestUser;
  let categoryId: string;
  let commissionBps: number;
  const ids: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const commission = (amount: number) =>
    Math.floor((amount * commissionBps + 5_000) / 10_000);

  const cleanup = async () => {
    const users = { email: { endsWith: DOMAIN } };
    const sellers = (
      await prisma.user.findMany({ where: users, select: { id: true } })
    ).map((u) => u.id);
    await prisma.analyticsDailySellerSales.deleteMany({
      where: { sellerId: { in: sellers } },
    });
    await prisma.analyticsDailyProductSales.deleteMany({
      where: { sellerId: { in: sellers } },
    });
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

  const seller = async (name: string) => {
    const created = await user(name, [ROLE.CUSTOMER, ROLE.SELLER]);
    await prisma.sellerProfile.create({
      data: {
        userId: created.id,
        storeName: `${MARK} ${name}`,
        status: 'APPROVED',
      },
    });
    return created;
  };

  const product = async (name: string, owner: TestUser, price: number) => {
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
          stock: 20,
        },
      })
    ).id;
  };

  const summary = async () =>
    (
      await http()
        .get('/api/v1/admin/analytics/summary')
        .set(admin.auth)
        .expect(200)
    ).body as SummaryBody;

  const dashboard = async (owner: TestUser) =>
    (
      await http()
        .get('/api/v1/seller/analytics/dashboard')
        .set(owner.auth)
        .expect(200)
    ).body as { sales: SalesBody; earnings: number } & Record<string, unknown>;

  const orderOf = async (id: string) =>
    (await http().get(`/api/v1/orders/${id}`).set(buyer.auth).expect(200))
      .body as OrderBody;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    commissionBps = app
      .get(ConfigService<Env, true>)
      .get('PLATFORM_COMMISSION_BPS', { infer: true });
    await cleanup();

    alpha = await seller('alpha');
    beta = await seller('beta');
    buyer = await user('buyer', [ROLE.CUSTOMER]);
    admin = await user('admin', [ROLE.ADMIN]);
    categoryId = (
      await prisma.category.create({
        data: { name: 'Analytics e2e', slug: `${MARK}-cat` },
      })
    ).id;
    await product('kettle', alpha, 3_000);
    await product('rug', beta, 12_345);

    worker = await createTestWorker();
  });

  afterAll(async () => {
    await worker?.close();
    await cleanup();
    await app.close();
  });

  it('projects a paid multi-vendor checkout and a refund into the read models', async () => {
    const before = await summary();

    for (const [name, quantity] of [
      ['kettle', 2],
      ['rug', 1],
    ] as const) {
      await http()
        .put(`/api/v1/cart/items/${ids[name]}`)
        .set(buyer.auth)
        .send({ quantity })
        .expect(200);
    }
    const placed = await http()
      .post('/api/v1/checkout')
      .set(buyer.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({})
      .expect(201);
    const orderId = (placed.body as OrderBody).id;

    await vi.waitFor(async () => {
      expect((await dashboard(alpha)).sales).toEqual({
        ordersCount: 1,
        unitsSold: 2,
        grossAmount: 6_000,
        refundedAmount: 0,
        netAmount: 6_000,
        commissionAmount: commission(6_000),
      });
      expect((await dashboard(beta)).sales.grossAmount).toBe(12_345);
    }, WAIT);

    const after = await summary();
    expect(after.platformRevenue).toBe(after.sales.commissionAmount);
    expect(
      after.funnel.cartsCreated - before.funnel.cartsCreated,
    ).toBeGreaterThanOrEqual(1);
    await vi.waitFor(async () => {
      const funnel = (await summary()).funnel;
      expect(
        funnel.ordersPaid - before.funnel.ordersPaid,
      ).toBeGreaterThanOrEqual(1);
    }, WAIT);

    const order = await orderOf(orderId);
    const alphaOrder = order.sellerOrders.find(
      (so) => so.seller.id === alpha.id,
    )!;
    const row = await prisma.outboxEvent.findFirstOrThrow({
      where: { aggregateId: alphaOrder.id, eventType: 'seller_order.created' },
    });
    const redelivered = {
      id: row.id,
      type: row.eventType,
      aggregateType: row.aggregateType,
      aggregateId: row.aggregateId,
      aggregateVersion: row.aggregateVersion,
      payload: row.payload,
      correlationId: row.correlationId,
      occurredAt: row.createdAt.toISOString(),
    } as DomainEvent;
    await worker.get(AnalyticsProjectionHandler).handle(redelivered);
    expect((await dashboard(alpha)).sales.grossAmount).toBe(6_000);

    await http()
      .post(`/api/v1/seller/orders/${alphaOrder.id}/refunds`)
      .set(alpha.auth)
      .set('Idempotency-Key', `e2e-${randomUUID()}`)
      .send({
        items: [{ itemId: alphaOrder.items[0].id, quantity: 1 }],
        reason: 'Dented',
      })
      .expect(200);

    await vi.waitFor(async () => {
      const { sales, earnings } = await dashboard(alpha);
      expect(sales).toMatchObject({
        refundedAmount: 3_000,
        netAmount: 3_000,
        commissionAmount: commission(3_000),
      });
      expect(earnings).toBe(3_000 - commission(3_000));
    }, WAIT);

    const top = await http()
      .get('/api/v1/admin/analytics/top-products')
      .query({ limit: 50 })
      .set(admin.auth)
      .expect(200);
    const mine = (
      top.body.items as { productId: string; unitsSold: number }[]
    ).filter((item) => [ids.kettle, ids.rug].includes(item.productId));
    expect(mine).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ productId: ids.kettle, unitsSold: 1 }),
        expect.objectContaining({ productId: ids.rug, unitsSold: 1 }),
      ]),
    );

    const ranking = await http()
      .get('/api/v1/admin/analytics/sellers')
      .query({ limit: 100 })
      .set(admin.auth)
      .expect(200);
    const ours = (
      ranking.body.items as { sellerId: string; netAmount: number }[]
    ).filter((item) => [alpha.id, beta.id].includes(item.sellerId));
    expect(ours.map((item) => item.sellerId)).toEqual([beta.id, alpha.id]);
    expect(ours[1]).toMatchObject({
      storeName: `${MARK} alpha`,
      netAmount: 3_000,
      sellerEarnings: 3_000 - commission(3_000),
    });
  });

  it('serves a zero-filled 30-day chart compared with the previous period', async () => {
    const chart = await http()
      .get('/api/v1/seller/analytics/sales-chart')
      .set(beta.auth)
      .expect(200);
    const { current, previous, change } = chart.body as {
      current: {
        days: { day: string; grossAmount: number }[];
        totals: SalesBody;
      };
      previous: { days: unknown[]; totals: SalesBody };
      change: { netAmount: number | null };
    };
    expect(current.days).toHaveLength(30);
    expect(previous.days).toHaveLength(30);
    expect(current.days.at(-1)).toMatchObject({
      day: new Date().toISOString().slice(0, 10),
      grossAmount: 12_345,
    });
    expect(current.totals.grossAmount).toBe(12_345);
    expect(previous.totals.grossAmount).toBe(0);
    expect(change.netAmount).toBeNull();
  });

  it('shows live auctions on the seller dashboard', async () => {
    const lot = await prisma.product.create({
      data: {
        sellerId: alpha.id,
        categoryId,
        type: 'AUCTION',
        status: 'ACTIVE',
        title: `${MARK} watch`,
        description: 'fixture',
        stock: 1,
        auction: {
          create: {
            startPrice: 5_000,
            bidStep: 500,
            currentPrice: 6_000,
            bidsCount: 2,
            status: 'ACTIVE',
            startsAt: new Date(Date.now() - 60_000),
            endsAt: new Date(Date.now() + 60 * 60_000),
          },
        },
      },
    });
    const board = await dashboard(alpha);
    expect(board.activeAuctions).toEqual([
      expect.objectContaining({
        productId: lot.id,
        currentPrice: 6_000,
        bidsCount: 2,
      }),
    ]);
    expect(board.ordersByStatus).toMatchObject({ NEW: 1 });
  });

  it('exports the report as CSV and JSON and validates the period', async () => {
    const csv = await http()
      .get('/api/v1/admin/analytics/export')
      .query({ format: 'csv' })
      .set(admin.auth)
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toMatch(
      /attachment; filename="marketplace-report-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"/,
    );
    const lines = csv.text.trim().split('\r\n');
    expect(lines[0]).toBe(
      'section,periodFrom,periodTo,day,sellerId,storeName,productId,title,ordersCount,unitsSold,grossAmount,refundedAmount,netAmount,commissionAmount,sellerEarnings,platformRevenue,cartsCreated,ordersPlaced,ordersPaid,cartToOrderRate,paymentSuccessRate',
    );
    expect(lines[1]).toMatch(/^summary,\d{4}-\d{2}-\d{2},\d{4}-\d{2}-\d{2},/);
    expect(lines.find((line) => line.startsWith(`seller,,,,${alpha.id}`))).toBe(
      `seller,,,,${alpha.id},${MARK} alpha,,,1,2,6000,3000,3000,${commission(3_000)},${3_000 - commission(3_000)},,,,,,`,
    );
    expect(lines.filter((line) => line.startsWith('daily,'))).toHaveLength(30);

    const json = await http()
      .get('/api/v1/admin/analytics/export')
      .query({ format: 'json' })
      .set(admin.auth)
      .expect(200);
    expect(json.headers['content-type']).toContain('application/json');
    const report = JSON.parse(json.text) as {
      summary: { period: { from: string; to: string } };
      sellers: { sellerId: string }[];
      daily: unknown[];
    };
    expect(report.daily).toHaveLength(30);
    expect(report.sellers.map((s) => s.sellerId)).toContain(beta.id);

    await http()
      .get('/api/v1/admin/analytics/summary')
      .query({ from: '2026-12-10', to: '2026-12-01' })
      .set(admin.auth)
      .expect(422)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.INVALID_PERIOD));
    await http()
      .get('/api/v1/admin/analytics/export')
      .set(admin.auth)
      .expect(400);
    await http()
      .get('/api/v1/admin/analytics/summary')
      .set(alpha.auth)
      .expect(403);
  });
});
