import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { CACHE_KEY, DI_TOKEN, ROLE } from '../../src/common/constants/index.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import type { SearchEngine } from '../../src/infrastructure/search/search-engine.port.js';
import { SearchIndexerService } from '../../src/modules/search-sync/services/search-indexer.service.js';
import { createTestApp } from '../utils/create-test-app.js';
import { createTestWorker } from '../utils/create-test-worker.js';
import { createUser, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'catalog.e2e.test';
const MARK = 'e2e-cat';

interface CatalogBody {
  items: { id: string; title: string; price: number | null; stock: number }[];
  meta: { total: number };
  facets: Record<string, Record<string, number>>;
  degraded: boolean;
}

describe('Catalog search, fallback & cache (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let redis: Redis;
  let admin: TestUser;
  let gadgets: TestUser;
  let books: TestUser;
  const ids: Record<string, string> = {};
  const category: Record<string, string> = {};
  const http = () => request(app.getHttpServer());

  const browse = async (qs: string, target = app) =>
    (
      await request(target.getHttpServer())
        .get(`/api/v1/products?${qs}`)
        .expect(200)
    ).body as CatalogBody;

  const titles = (body: CatalogBody) => body.items.map((p) => p.title).sort();

  const cleanup = async () => {
    await prisma.product.deleteMany({
      where: { seller: { user: { email: { endsWith: DOMAIN } } } },
    });
    for (const slug of [`${MARK}-cameras`, `${MARK}-electronics`]) {
      await prisma.category.deleteMany({ where: { slug } });
    }
    await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  };

  const seller = async (name: string) => {
    const user = await createUser(app, prisma, `${name}@${DOMAIN}`, [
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
    key: string,
    data: {
      title: string;
      sellerId: string;
      categoryId: string;
      price: number;
      stock: number;
    },
  ) => {
    ids[key] = (
      await prisma.product.create({
        data: {
          ...data,
          type: 'FIXED_PRICE',
          status: 'ACTIVE',
          description: `${MARK} fixture`,
        },
      })
    ).id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    await cleanup();
    await redis.flushdb();

    admin = await createUser(app, prisma, `admin@${DOMAIN}`, [ROLE.ADMIN]);
    gadgets = await seller('gadgets');
    books = await seller('books');
    category.electronics = (
      await prisma.category.create({
        data: { name: 'Electronics', slug: `${MARK}-electronics` },
      })
    ).id;
    category.cameras = (
      await prisma.category.create({
        data: {
          name: 'Cameras',
          slug: `${MARK}-cameras`,
          parentId: category.electronics,
        },
      })
    ).id;

    await product('film', {
      title: 'Vintage film camera',
      sellerId: gadgets.id,
      categoryId: category.cameras,
      price: 250_000,
      stock: 1,
    });
    await product('digital', {
      title: 'Digital camera kit',
      sellerId: books.id,
      categoryId: category.cameras,
      price: 900_000,
      stock: 0,
    });
    await product('charger', {
      title: 'USB-C charger',
      sellerId: gadgets.id,
      categoryId: category.electronics,
      price: 50_000,
      stock: 10,
    });

    await app.get(SearchIndexerService).reindexAll();
  });

  beforeEach(async () => {
    await redis.flushdb();
  });

  afterAll(async () => {
    await cleanup();
    await app.get(SearchIndexerService).reindexAll();
    await app.close();
  });

  it('searches the index with typo tolerance and returns facets', async () => {
    const body = await browse(`q=camra&sellerId=${gadgets.id}`);
    expect(body.degraded).toBe(false);
    expect(titles(body)).toEqual(['Vintage film camera']);

    const all = await browse(`q=camera&categoryId=${category.electronics}`);
    expect(titles(all)).toEqual(['Digital camera kit', 'Vintage film camera']);
    expect(all.facets.sellerId).toEqual({ [gadgets.id]: 1, [books.id]: 1 });
    expect(all.facets.inStock).toEqual({ true: 1, false: 1 });
  });

  it('filters by category subtree, price, stock and sorts', async () => {
    expect(titles(await browse(`categoryId=${category.electronics}`))).toEqual([
      'Digital camera kit',
      'USB-C charger',
      'Vintage film camera',
    ]);
    expect(titles(await browse(`categoryId=${category.cameras}`))).toEqual([
      'Digital camera kit',
      'Vintage film camera',
    ]);

    const sorted = await browse(
      `categoryId=${category.electronics}&sort=price_desc&minPrice=50000&maxPrice=300000`,
    );
    expect(sorted.items.map((p) => p.title)).toEqual([
      'Vintage film camera',
      'USB-C charger',
    ]);

    expect(
      titles(await browse(`categoryId=${category.electronics}&inStock=false`)),
    ).toEqual(['Digital camera kit']);
  });

  it('validates catalog queries', async () => {
    await http()
      .get(`/api/v1/products?q=${'x'.repeat(101)}`)
      .expect(400);
    await http().get('/api/v1/products?minPrice=500&maxPrice=100').expect(400);
    await http().get('/api/v1/products?inStock=maybe').expect(400);
    await http().get('/api/v1/products?sort=random').expect(400);
  });

  it('keeps the catalog working on Postgres when the search engine is down', async () => {
    const engine = app.get<SearchEngine>(DI_TOKEN.SEARCH_ENGINE);
    const outage = vi
      .spyOn(engine, 'searchProducts')
      .mockRejectedValue(new Error('connect ECONNREFUSED'));
    try {
      const body = await browse(
        `q=camera&categoryId=${category.electronics}&inStock=true`,
      );
      expect(body.degraded).toBe(true);
      expect(titles(body)).toEqual(['Vintage film camera']);
      expect(body.facets.type).toEqual({ FIXED_PRICE: 1 });

      const sorted = await browse(
        `categoryId=${category.electronics}&sort=price_asc`,
      );
      expect(sorted.items.map((p) => p.price)).toEqual([
        50_000, 250_000, 900_000,
      ]);
      expect(await redis.keys('cache:catalog:*')).toHaveLength(0);

      const metrics = await http().get('/metrics');
      expect(metrics.text).toMatch(/search_degraded_total\{[^}]*\} [1-9]/);
    } finally {
      outage.mockRestore();
    }
  });

  it('caches product pages and invalidates them when the seller edits', async () => {
    const path = `/api/v1/products/${ids.charger}`;
    const first = await http().get(path).expect(200);
    expect(await redis.exists(CACHE_KEY.product(ids.charger))).toBe(1);

    await prisma.product.update({
      where: { id: ids.charger },
      data: { title: 'Changed behind the cache' },
    });
    expect((await http().get(path).expect(200)).body.title).toBe(
      'USB-C charger',
    );

    const fresh = await prisma.product.findUniqueOrThrow({
      where: { id: ids.charger },
    });
    await http()
      .patch(`/api/v1/seller/products/${ids.charger}`)
      .set(gadgets.auth)
      .send({ version: fresh.version, price: 45_000 })
      .expect(200);

    expect(await redis.exists(CACHE_KEY.product(ids.charger))).toBe(0);
    const after = await http().get(path).expect(200);
    expect(after.body).toMatchObject({
      price: 45_000,
      title: 'Changed behind the cache',
    });
    expect(first.body.price).toBe(50_000);
  });

  it('keeps catalog pages across stock changes and drops them when the index changes', async () => {
    const qs = `categoryId=${category.cameras}`;
    const generationNow = async () =>
      Number((await redis.get(CACHE_KEY.catalogGeneration)) ?? 0);
    const filmIn = (body: Awaited<ReturnType<typeof browse>>) =>
      body.items.find((p) => p.id === ids.film)!;
    const indexer = app.get(SearchIndexerService);
    await indexer.syncProducts([ids.film]);
    await browse(qs);
    const generation = await generationNow();
    expect(await redis.keys(`cache:catalog:g${generation}:*`)).toHaveLength(1);

    const film = await prisma.product.findUniqueOrThrow({
      where: { id: ids.film },
    });
    await http()
      .patch(`/api/v1/seller/products/${ids.film}`)
      .set(gadgets.auth)
      .send({ version: film.version, stock: film.stock + 4 })
      .expect(200);
    await indexer.syncProducts([ids.film]);

    expect(await generationNow()).toBe(generation);
    expect(filmIn(await browse(qs)).stock).toBe(film.stock + 4);

    await http()
      .patch(`/api/v1/seller/products/${ids.film}`)
      .set(gadgets.auth)
      .send({ version: film.version + 1, price: 55_000 })
      .expect(200);
    await indexer.syncProducts([ids.film]);

    expect(await generationNow()).toBe(generation + 1);
    expect(filmIn(await browse(qs)).price).toBe(55_000);
  });

  it('pages exactly past the first thousand hits', async () => {
    const engine = app.get<SearchEngine>(DI_TOKEN.SEARCH_ENGINE);
    const sellerId = randomUUID();
    const documents = Array.from({ length: 1_030 }, (_, index) => ({
      id: randomUUID(),
      title: `Bulk item ${index}`,
      description: '',
      type: 'FIXED_PRICE' as const,
      categoryId: category.cameras,
      categoryName: 'Cameras',
      categoryPath: [category.cameras],
      sellerId,
      sellerName: 'bulk',
      price: 1_000 + index,
      rating: 0,
      ratingCount: 0,
      inStock: true,
      createdAt: index,
      version: 1,
    }));
    await engine.ensureProductIndex();
    await engine.upsertProducts(documents);
    try {
      const page = { sellerId, sort: 'price_asc', limit: 20 } as const;
      const last = await engine.searchProducts({ ...page, offset: 1_020 });
      expect(last.total).toBe(1_030);
      expect(last.ids).toEqual(documents.slice(1_020).map((d) => d.id));

      const unaligned = await engine.searchProducts({ ...page, offset: 1_025 });
      expect(unaligned.ids).toHaveLength(5);

      const body = await browse(`sellerId=${sellerId}&offset=1020&limit=20`);
      expect(body.meta.total).toBe(1_030);
      await http().get('/api/v1/products?offset=10000').expect(400);
    } finally {
      await engine.deleteProducts(documents.map((d) => d.id));
    }
  });

  it('lets admins trigger a zero-downtime full reindex', async () => {
    await http()
      .post('/api/v1/admin/search/reindex')
      .set(gadgets.auth)
      .expect(403);
    const res = await http()
      .post('/api/v1/admin/search/reindex')
      .set(admin.auth)
      .expect(200);
    expect(res.body.indexed).toBeGreaterThanOrEqual(3);
    expect(titles(await browse(`categoryId=${category.electronics}`))).toEqual([
      'Changed behind the cache',
      'Digital camera kit',
      'Vintage film camera',
    ]);
  });

  it('syncs the index from outbox events through the worker', async () => {
    let worker: TestingModule | undefined;
    try {
      worker = await createTestWorker();
      await http()
        .post(`/api/v1/seller/products/${ids.film}/archive`)
        .set(gadgets.auth)
        .expect(200);

      await vi.waitFor(
        async () => {
          await redis.flushdb();
          const body = await browse(`categoryId=${category.cameras}`);
          expect(titles(body)).toEqual(['Digital camera kit']);
        },
        { timeout: 15_000, interval: 250 },
      );
    } finally {
      await worker?.close();
    }
  });
});
