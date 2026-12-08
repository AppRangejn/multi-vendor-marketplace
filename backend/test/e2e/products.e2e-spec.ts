import type { INestApplication } from '@nestjs/common';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  DI_TOKEN,
  ERROR_CODE,
  ROLE,
} from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'products.e2e.test';
const MARK = 'e2e-pr';

describe('Products, moderation & IDOR (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: TestUser;
  let seller: TestUser;
  let rival: TestUser;
  let customer: TestUser;
  let categoryId: string;
  let otherCategoryId: string;
  const http = () => request(app.getHttpServer());

  const cleanup = async () => {
    await prisma.product.deleteMany({
      where: { seller: { user: { email: { endsWith: DOMAIN } } } },
    });
    await prisma.category.deleteMany({ where: { slug: { startsWith: MARK } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  };

  const approvedSeller = async (name: string) => {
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

  const fixedProduct = (overrides: Record<string, unknown> = {}) => ({
    type: 'FIXED_PRICE',
    categoryId,
    title: 'Desk lamp',
    description: 'Warm light',
    price: 129_900,
    stock: 3,
    ...overrides,
  });

  const createAndPublish = async (overrides: Record<string, unknown> = {}) => {
    const created = await http()
      .post('/api/v1/seller/products')
      .set(seller.auth)
      .send(fixedProduct(overrides))
      .expect(201);
    await http()
      .post(`/api/v1/seller/products/${created.body.id}/submit`)
      .set(seller.auth)
      .expect(200);
    const approved = await http()
      .post(`/api/v1/admin/products/${created.body.id}/approve`)
      .set(admin.auth)
      .expect(200);
    return approved.body as { id: string; version: number };
  };

  const eventsFor = async (productId: string) =>
    (
      await prisma.outboxEvent.findMany({
        where: { aggregateId: productId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    ).map((e) => e.eventType);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanup();
    admin = await createUser(app, prisma, `admin@${DOMAIN}`, [ROLE.ADMIN]);
    customer = await createUser(app, prisma, `customer@${DOMAIN}`, [
      ROLE.CUSTOMER,
    ]);
    seller = await approvedSeller('seller');
    rival = await approvedSeller('rival');
    categoryId = (
      await prisma.category.create({
        data: { name: 'Lamps', slug: `${MARK}-lamps` },
      })
    ).id;
    otherCategoryId = (
      await prisma.category.create({
        data: { name: 'Clocks', slug: `${MARK}-clocks` },
      })
    ).id;
  });

  beforeEach(async () => {
    await app.get<Redis>(DI_TOKEN.REDIS_CLIENT).flushdb();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('runs draft → moderation → live and only shows live products publicly', async () => {
    const draft = await http()
      .post('/api/v1/seller/products')
      .set(seller.auth)
      .send(fixedProduct({ title: '  Desk lamp  ' }))
      .expect(201);
    expect(draft.body).toMatchObject({
      status: 'DRAFT',
      version: 1,
      title: 'Desk lamp',
      price: 129_900,
      stock: 3,
      seller: { id: seller.id },
      auction: null,
    });
    const id = draft.body.id as string;
    await http().get(`/api/v1/products/${id}`).expect(404);

    await http()
      .post(`/api/v1/admin/products/${id}/approve`)
      .set(admin.auth)
      .expect(409)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION),
      );

    await http()
      .post(`/api/v1/seller/products/${id}/submit`)
      .set(seller.auth)
      .expect(200);
    await http()
      .patch(`/api/v1/seller/products/${id}`)
      .set(seller.auth)
      .send({ version: 2, price: 1 })
      .expect(409)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.PRODUCT_NOT_EDITABLE),
      );

    const queue = await http()
      .get('/api/v1/admin/products?limit=100')
      .set(admin.auth)
      .expect(200);
    expect(queue.body.items.map((p: { id: string }) => p.id)).toContain(id);

    await http()
      .post(`/api/v1/admin/products/${id}/approve`)
      .set(admin.auth)
      .expect(200);

    const live = await http().get(`/api/v1/products/${id}`).expect(200);
    expect(live.body).toMatchObject({
      id,
      inStock: true,
      seller: { id: seller.id, storeName: `${MARK} seller` },
      category: { id: categoryId, slug: `${MARK}-lamps` },
      rating: { average: 0, count: 0 },
    });
    expect(live.body).not.toHaveProperty('moderationNote');
    expect(await eventsFor(id)).toEqual([
      'product.created',
      'product.updated',
      'product.updated',
    ]);
  });

  it('hides products of other sellers (IDOR) and keeps seller routes role-gated', async () => {
    const product = await createAndPublish();
    const foreign = `/api/v1/seller/products/${product.id}`;

    await http().get(foreign).set(rival.auth).expect(404);
    await http()
      .patch(foreign)
      .set(rival.auth)
      .send({ version: product.version, price: 1 })
      .expect(404);
    await http().post(`${foreign}/archive`).set(rival.auth).expect(404);
    await http().delete(foreign).set(rival.auth).expect(404);
    await http().get(foreign).set(customer.auth).expect(403);
    await http()
      .post('/api/v1/admin/products/x/approve')
      .set(seller.auth)
      .expect(403);

    const rivalList = await http()
      .get('/api/v1/seller/products')
      .set(rival.auth)
      .expect(200);
    expect(rivalList.body.items.map((p: { id: string }) => p.id)).not.toContain(
      product.id,
    );

    const untouched = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(untouched).toMatchObject({
      price: 129_900,
      deletedAt: null,
      status: 'ACTIVE',
    });
  });

  it('requires an approved seller profile even with the SELLER role', async () => {
    const pending = await createUser(app, prisma, `pending@${DOMAIN}`, [
      ROLE.SELLER,
    ]);
    await http()
      .post('/api/v1/seller/products')
      .set(pending.auth)
      .send(fixedProduct())
      .expect(403)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.SELLER_NOT_APPROVED),
      );
  });

  it('protects edits with optimistic locking', async () => {
    const product = await createAndPublish();
    const path = `/api/v1/seller/products/${product.id}`;

    await http()
      .patch(path)
      .set(seller.auth)
      .send({ version: product.version - 1, price: 99_900 })
      .expect(409)
      .expect((res) =>
        expect(res.body).toMatchObject({
          code: ERROR_CODE.STALE_VERSION,
          details: { currentVersion: product.version },
        }),
      );

    const results = await Promise.all(
      [99_900, 89_900].map((price) =>
        http()
          .patch(path)
          .set(seller.auth)
          .send({ version: product.version, price }),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    const winner = results.find((r) => r.status === 200)!;
    expect(winner.body).toMatchObject({
      status: 'ACTIVE',
      version: product.version + 1,
    });

    const restocked = await http()
      .patch(path)
      .set(seller.auth)
      .send({ version: winner.body.version, stock: 0 })
      .expect(200);
    expect(restocked.body).toMatchObject({ status: 'ACTIVE', inStock: false });
    expect(await eventsFor(product.id)).toEqual(
      expect.arrayContaining(['product.stock_changed']),
    );

    const retitled = await http()
      .patch(path)
      .set(seller.auth)
      .send({ version: restocked.body.version, categoryId: otherCategoryId })
      .expect(200);
    expect(retitled.body.status).toBe('PENDING_MODERATION');
    await http().get(`/api/v1/products/${product.id}`).expect(404);
  });

  it('validates product payloads', async () => {
    const post = (body: Record<string, unknown>) =>
      http().post('/api/v1/seller/products').set(seller.auth).send(body);

    await post(fixedProduct({ price: undefined }))
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.PRODUCT_TYPE_MISMATCH),
      );
    await post(fixedProduct({ price: -5, stock: 1.5, title: '' })).expect(400);
    await post(
      fixedProduct({ categoryId: '00000000-0000-4000-8000-000000000000' }),
    )
      .expect(422)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.NOT_FOUND));
    await post(fixedProduct({ status: 'ACTIVE', sellerId: rival.id })).expect(
      400,
    );
  });

  it('manages auction lots and locks them once bidding is live', async () => {
    const inMinutes = (m: number) =>
      new Date(Date.now() + m * 60_000).toISOString();
    const auctionBody = {
      type: 'AUCTION',
      categoryId,
      title: 'Vintage watch',
      description: '1970s',
      auction: { startPrice: 50_000, bidStep: 1_000, endsAt: inMinutes(60) },
    };

    await http()
      .post('/api/v1/seller/products')
      .set(seller.auth)
      .send({
        ...auctionBody,
        auction: { ...auctionBody.auction, endsAt: inMinutes(-5) },
      })
      .expect(422)
      .expect((res) =>
        expect(res.body.code).toBe(ERROR_CODE.INVALID_AUCTION_SCHEDULE),
      );

    const lot = await http()
      .post('/api/v1/seller/products')
      .set(seller.auth)
      .send(auctionBody)
      .expect(201);
    expect(lot.body).toMatchObject({
      price: null,
      stock: 1,
      auction: {
        startPrice: 50_000,
        currentPrice: 50_000,
        minNextBid: 50_000,
        status: 'SCHEDULED',
      },
    });
    const id = lot.body.id as string;

    await http()
      .post(`/api/v1/seller/products/${id}/submit`)
      .set(seller.auth)
      .expect(200);
    await http()
      .post(`/api/v1/admin/products/${id}/reject`)
      .set(admin.auth)
      .send({ note: 'Add photos of the dial' })
      .expect(200);

    const rejected = await http()
      .get(`/api/v1/seller/products/${id}`)
      .set(seller.auth);
    expect(rejected.body).toMatchObject({
      status: 'REJECTED',
      moderationNote: 'Add photos of the dial',
    });

    const edited = await http()
      .patch(`/api/v1/seller/products/${id}`)
      .set(seller.auth)
      .send({ version: rejected.body.version, auction: { startPrice: 40_000 } })
      .expect(200);
    expect(edited.body.auction).toMatchObject({
      startPrice: 40_000,
      currentPrice: 40_000,
    });

    await http()
      .post(`/api/v1/seller/products/${id}/submit`)
      .set(seller.auth)
      .expect(200);
    const live = await http()
      .post(`/api/v1/admin/products/${id}/approve`)
      .set(admin.auth)
      .expect(200);
    expect(live.body.moderationNote).toBeNull();

    await http()
      .patch(`/api/v1/seller/products/${id}`)
      .set(seller.auth)
      .send({ version: live.body.version, auction: { bidStep: 5_000 } })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.AUCTION_LOCKED));

    await prisma.auction.update({
      where: { productId: id },
      data: { status: 'ACTIVE', bidsCount: 2, currentPrice: 42_000 },
    });
    await http()
      .post(`/api/v1/seller/products/${id}/archive`)
      .set(seller.auth)
      .expect(409)
      .expect((res) => expect(res.body.code).toBe(ERROR_CODE.AUCTION_LOCKED));
    await http()
      .delete(`/api/v1/seller/products/${id}`)
      .set(seller.auth)
      .expect(409);

    const page = await http().get(`/api/v1/products/${id}`).expect(200);
    expect(page.body.auction).toMatchObject({
      currentPrice: 42_000,
      minNextBid: 43_000,
    });
  });

  it('lists similar live products from the same category', async () => {
    const main = await createAndPublish({ title: 'Main lamp' });
    const sibling = await createAndPublish({ title: 'Sibling lamp' });
    const other = await createAndPublish({
      title: 'Clock',
      categoryId: otherCategoryId,
    });

    const similar = await http()
      .get(`/api/v1/products/${main.id}/similar`)
      .expect(200);
    const ids = similar.body.map((p: { id: string }) => p.id);
    expect(ids).toContain(sibling.id);
    expect(ids).not.toContain(main.id);
    expect(ids).not.toContain(other.id);
  });

  it('soft-deletes products and publishes product.deleted', async () => {
    const product = await createAndPublish();
    await http()
      .delete(`/api/v1/seller/products/${product.id}`)
      .set(seller.auth)
      .expect(204);

    await http().get(`/api/v1/products/${product.id}`).expect(404);
    await http()
      .get(`/api/v1/seller/products/${product.id}`)
      .set(seller.auth)
      .expect(404);
    const row = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(row.status).toBe('ARCHIVED');
    expect((await eventsFor(product.id)).at(-1)).toBe('product.deleted');
  });
});
