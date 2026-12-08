import { randomUUID } from 'node:crypto';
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
import { createUser, login, type TestUser } from '../utils/test-users.js';

const DOMAIN = 'sellers.e2e.test';
const RUN = 'e2e-sc';

describe('Sellers & categories (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: TestUser;
  let otherAdmin: TestUser;
  const http = () => request(app.getHttpServer());

  const cleanup = async () => {
    await prisma.product.deleteMany({
      where: { seller: { user: { email: { endsWith: DOMAIN } } } },
    });
    for (;;) {
      const { count } = await prisma.category.deleteMany({
        where: { slug: { contains: RUN }, children: { none: {} } },
      });
      if (count === 0) break;
    }
    await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  };

  const outboxEvents = (aggregateId: string) =>
    prisma.outboxEvent.findMany({
      where: { aggregateId },
      orderBy: { createdAt: 'asc' },
    });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanup();
    admin = await createUser(app, prisma, `admin-${RUN}@${DOMAIN}`, [
      ROLE.ADMIN,
    ]);
    otherAdmin = await createUser(app, prisma, `admin2-${RUN}@${DOMAIN}`, [
      ROLE.CUSTOMER,
      ROLE.ADMIN,
    ]);
  });

  beforeEach(async () => {
    await app.get<Redis>(DI_TOKEN.REDIS_CLIENT).flushdb();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  describe('seller applications', () => {
    let customer: TestUser;

    beforeAll(async () => {
      customer = await createUser(app, prisma, `shop-${RUN}@${DOMAIN}`, [
        ROLE.CUSTOMER,
      ]);
    });

    it('runs the apply → approve flow and grants the SELLER role', async () => {
      const applied = await http()
        .post('/api/v1/sellers/application')
        .set(customer.auth)
        .send({ storeName: `  Gadget ${RUN}  `, description: 'Phones' })
        .expect(201);
      expect(applied.body).toMatchObject({
        userId: customer.id,
        storeName: `Gadget ${RUN}`,
        status: 'PENDING',
      });

      await http()
        .post('/api/v1/sellers/application')
        .set(customer.auth)
        .send({ storeName: `Another ${RUN}` })
        .expect(409)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.SELLER_APPLICATION_EXISTS),
        );

      await http().get(`/api/v1/sellers/${customer.id}`).expect(404);

      const pending = await http()
        .get('/api/v1/admin/sellers/applications?status=PENDING&limit=100')
        .set(admin.auth)
        .expect(200);
      expect(pending.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            userId: customer.id,
            user: expect.objectContaining({ email: customer.email }),
          }),
        ]),
      );

      const approved = await http()
        .post(`/api/v1/admin/sellers/applications/${customer.id}/approve`)
        .set(admin.auth)
        .expect(200);
      expect(approved.body).toMatchObject({
        status: 'APPROVED',
        rejectReason: null,
      });

      await http()
        .post(`/api/v1/admin/sellers/applications/${customer.id}/approve`)
        .set(otherAdmin.auth)
        .expect(409)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.INVALID_STATUS_TRANSITION),
        );

      const user = await prisma.user.findUniqueOrThrow({
        where: { id: customer.id },
      });
      expect(user.roles).toEqual([ROLE.CUSTOMER, ROLE.SELLER]);

      const relogged = await login(app, customer.email);
      const me = await http()
        .get('/api/v1/users/me')
        .set(relogged.auth)
        .expect(200);
      expect(me.body.roles).toContain(ROLE.SELLER);

      await http()
        .get(`/api/v1/sellers/${customer.id}`)
        .expect(200)
        .expect((res) =>
          expect(res.body).toEqual({
            userId: customer.id,
            storeName: `Gadget ${RUN}`,
            description: 'Phones',
            since: expect.any(String),
          }),
        );

      expect((await outboxEvents(customer.id)).map((e) => e.eventType)).toEqual(
        ['seller.approved'],
      );
    });

    it('lets a rejected applicant see the reason and resubmit', async () => {
      const applicant = await createUser(
        app,
        prisma,
        `rejected-${RUN}@${DOMAIN}`,
        [ROLE.CUSTOMER],
      );
      await http()
        .post('/api/v1/sellers/application')
        .set(applicant.auth)
        .send({ storeName: `Books ${RUN}` })
        .expect(201);

      await http()
        .post(`/api/v1/admin/sellers/applications/${applicant.id}/reject`)
        .set(admin.auth)
        .send({ reason: 'Missing documents' })
        .expect(200);

      await http()
        .get('/api/v1/sellers/application')
        .set(applicant.auth)
        .expect(200)
        .expect((res) =>
          expect(res.body).toMatchObject({
            status: 'REJECTED',
            rejectReason: 'Missing documents',
          }),
        );

      await http()
        .post('/api/v1/sellers/application')
        .set(applicant.auth)
        .send({ storeName: `Books ${RUN} v2` })
        .expect(201)
        .expect((res) =>
          expect(res.body).toMatchObject({
            status: 'PENDING',
            storeName: `Books ${RUN} v2`,
            rejectReason: null,
          }),
        );

      expect(
        (await outboxEvents(applicant.id)).map((e) => e.eventType),
      ).toEqual(['seller.rejected']);
    });

    it('rejects a store name taken by another seller, case-insensitively', async () => {
      const copycat = await createUser(
        app,
        prisma,
        `copycat-${RUN}@${DOMAIN}`,
        [ROLE.CUSTOMER],
      );
      await http()
        .post('/api/v1/sellers/application')
        .set(copycat.auth)
        .send({ storeName: `GADGET ${RUN}` })
        .expect(409)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.STORE_NAME_TAKEN),
        );
    });

    it('forbids moderating your own application', async () => {
      await http()
        .post('/api/v1/sellers/application')
        .set(otherAdmin.auth)
        .send({ storeName: `Admin shop ${RUN}` })
        .expect(201);
      await http()
        .post(`/api/v1/admin/sellers/applications/${otherAdmin.id}/approve`)
        .set(otherAdmin.auth)
        .expect(403)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.SELF_MODERATION_FORBIDDEN),
        );
    });

    it('keeps moderation endpoints admin-only', async () => {
      await http()
        .get('/api/v1/admin/sellers/applications')
        .set(customer.auth)
        .expect(403);
      await http()
        .post(`/api/v1/admin/sellers/applications/${customer.id}/approve`)
        .set(customer.auth)
        .expect(403);
      await http().get('/api/v1/admin/sellers/applications').expect(401);
    });

    it('validates input', async () => {
      await http()
        .post(`/api/v1/admin/sellers/applications/not-a-uuid/approve`)
        .set(admin.auth)
        .expect(400);
      await http()
        .post(`/api/v1/admin/sellers/applications/${randomUUID()}/approve`)
        .set(admin.auth)
        .expect(404);
      await http()
        .post(`/api/v1/admin/sellers/applications/${customer.id}/reject`)
        .set(admin.auth)
        .send({ reason: '   ' })
        .expect(400);
    });
  });

  describe('categories', () => {
    const create = (body: Record<string, unknown>, auth = admin.auth) =>
      http().post('/api/v1/admin/categories').set(auth).send(body);

    it('creates categories with transliterated, unique slugs', async () => {
      const first = await create({ name: `Побутова техніка ${RUN}` }).expect(
        201,
      );
      expect(first.body).toMatchObject({
        slug: `pobutova-tekhnika-${RUN}`,
        parentId: null,
      });

      const duplicate = await create({
        name: `Побутова Техніка ${RUN}`,
      }).expect(201);
      expect(duplicate.body.slug).toBe(`pobutova-tekhnika-${RUN}-2`);

      await create({ name: 'Anything', slug: `pobutova-tekhnika-${RUN}` })
        .expect(409)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.CATEGORY_SLUG_TAKEN),
        );

      await create({ name: 'Bad slug', slug: 'Not A Slug' }).expect(400);

      const events = await outboxEvents(first.body.id);
      expect(events).toEqual([
        expect.objectContaining({
          eventType: 'category.changed',
          payload: expect.objectContaining({ action: 'created' }),
        }),
      ]);
    });

    it('serves the public tree and details with breadcrumbs', async () => {
      const root = (await create({ name: `Electronics ${RUN}` }).expect(201))
        .body;
      const phones = (
        await create({ name: `Phones ${RUN}`, parentId: root.id }).expect(201)
      ).body;
      const android = (
        await create({ name: `Android ${RUN}`, parentId: phones.id }).expect(
          201,
        )
      ).body;

      await create({ name: `Too deep ${RUN}`, parentId: android.id })
        .expect(422)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.CATEGORY_TOO_DEEP),
        );

      const tree = await http().get('/api/v1/categories').expect(200);
      const rootNode = (
        tree.body as { id: string; children: unknown[] }[]
      ).find((node) => node.id === root.id);
      expect(rootNode).toMatchObject({
        children: [
          expect.objectContaining({
            id: phones.id,
            children: [
              expect.objectContaining({ id: android.id, children: [] }),
            ],
          }),
        ],
      });

      const details = await http()
        .get(`/api/v1/categories/${android.slug}`)
        .expect(200);
      expect(details.body.path.map((c: { id: string }) => c.id)).toEqual([
        root.id,
        phones.id,
        android.id,
      ]);

      await http()
        .patch(`/api/v1/admin/categories/${root.id}`)
        .set(admin.auth)
        .send({ parentId: android.id })
        .expect(422)
        .expect((res) => expect(res.body.code).toBe(ERROR_CODE.CATEGORY_CYCLE));

      const moved = await http()
        .patch(`/api/v1/admin/categories/${android.id}`)
        .set(admin.auth)
        .send({ parentId: null, name: `Android OS ${RUN}` })
        .expect(200);
      expect(moved.body).toMatchObject({
        parentId: null,
        name: `Android OS ${RUN}`,
        slug: android.slug,
      });

      await http()
        .delete(`/api/v1/admin/categories/${root.id}`)
        .set(admin.auth)
        .expect(409)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.CATEGORY_HAS_CHILDREN),
        );

      await http()
        .delete(`/api/v1/admin/categories/${phones.id}`)
        .set(admin.auth)
        .expect(204);
      await http()
        .delete(`/api/v1/admin/categories/${root.id}`)
        .set(admin.auth)
        .expect(204);
      await http().get(`/api/v1/categories/${root.slug}`).expect(404);

      expect(
        (await outboxEvents(root.id)).map(
          (e) => (e.payload as { action: string }).action,
        ),
      ).toEqual(['created', 'deleted']);
    });

    it('blocks deleting a category that still has products', async () => {
      const category = (
        await create({ name: `With products ${RUN}` }).expect(201)
      ).body;
      const seller = await prisma.user.create({
        data: {
          email: `owner-${RUN}@${DOMAIN}`,
          name: 'Owner',
          roles: [ROLE.SELLER],
          sellerProfile: {
            create: { storeName: `Owner ${RUN}`, status: 'APPROVED' },
          },
        },
      });
      await prisma.product.create({
        data: {
          sellerId: seller.id,
          categoryId: category.id,
          type: 'FIXED_PRICE',
          title: 'Lamp',
          description: 'Desk lamp',
          price: 1000,
          stock: 1,
        },
      });

      await http()
        .delete(`/api/v1/admin/categories/${category.id}`)
        .set(admin.auth)
        .expect(409)
        .expect((res) =>
          expect(res.body.code).toBe(ERROR_CODE.CATEGORY_HAS_PRODUCTS),
        );
    });

    it('keeps category management admin-only', async () => {
      const customer = await createUser(app, prisma, `buyer-${RUN}@${DOMAIN}`, [
        ROLE.CUSTOMER,
      ]);
      await create({ name: 'Nope' }, customer.auth).expect(403);
      await http()
        .post('/api/v1/admin/categories')
        .send({ name: 'Nope' })
        .expect(401);
    });
  });
});
