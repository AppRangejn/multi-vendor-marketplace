import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? '' }),
});

const DEMO_PASSWORD = 'Password123!';

async function upsertUser(
  email: string,
  name: string,
  password: string,
  roles: ('CUSTOMER' | 'SELLER' | 'ADMIN')[],
) {
  return prisma.user.upsert({
    where: { email },
    update: { roles },
    create: {
      email,
      name,
      roles,
      emailVerified: true,
      passwordHash: await hash(password),
    },
  });
}

async function main(): Promise<void> {
  const admin = await upsertUser(
    process.env.SEED_ADMIN_EMAIL ?? 'admin@marketplace.local',
    'Admin',
    process.env.SEED_ADMIN_PASSWORD ?? 'Admin12345!',
    ['CUSTOMER', 'ADMIN'],
  );
  await upsertUser(
    'customer@marketplace.local',
    'Demo Customer',
    DEMO_PASSWORD,
    ['CUSTOMER'],
  );

  const sellers = await Promise.all(
    [
      {
        email: 'seller1@marketplace.local',
        name: 'Olena',
        store: 'Gadget Hub',
      },
      {
        email: 'seller2@marketplace.local',
        name: 'Taras',
        store: 'Book Corner',
      },
    ].map(async ({ email, name, store }) => {
      const user = await upsertUser(email, name, DEMO_PASSWORD, [
        'CUSTOMER',
        'SELLER',
      ]);
      await prisma.sellerProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          storeName: store,
          status: 'APPROVED',
          reviewedById: admin.id,
          reviewedAt: new Date(),
        },
      });
      return user;
    }),
  );

  const categories = Object.fromEntries(
    await Promise.all(
      [
        ['electronics', 'Electronics'],
        ['books', 'Books'],
        ['home', 'Home'],
      ].map(async ([slug, name]) => [
        slug,
        await prisma.category.upsert({
          where: { slug },
          update: {},
          create: { slug, name },
        }),
      ]),
    ),
  );

  const [gadgets, books] = sellers;
  if ((await prisma.product.count()) > 0) return;

  await prisma.product.createMany({
    data: [
      {
        sellerId: gadgets.id,
        categoryId: categories.electronics.id,
        title: 'Wireless Headphones',
        description: 'Noise cancelling, 30h battery.',
        price: 349_900,
        stock: 15,
      },
      {
        sellerId: gadgets.id,
        categoryId: categories.electronics.id,
        title: 'USB-C Charger 65W',
        description: 'GaN, 3 ports.',
        price: 129_900,
        stock: 3,
      },
      {
        sellerId: books.id,
        categoryId: categories.books.id,
        title: 'Designing Data-Intensive Applications',
        description: 'Martin Kleppmann.',
        price: 159_000,
        stock: 7,
      },
      {
        sellerId: books.id,
        categoryId: categories.home.id,
        title: 'Ceramic Mug',
        description: '350 ml.',
        price: 34_900,
        stock: 40,
      },
    ].map((p) => ({
      ...p,
      type: 'FIXED_PRICE' as const,
      status: 'ACTIVE' as const,
    })),
  });

  const now = Date.now();
  await prisma.product.create({
    data: {
      sellerId: gadgets.id,
      categoryId: categories.electronics.id,
      type: 'AUCTION',
      status: 'ACTIVE',
      title: 'Vintage Film Camera',
      description: 'Fully working, 1978.',
      stock: 1,
      auction: {
        create: {
          startPrice: 200_000,
          bidStep: 10_000,
          currentPrice: 200_000,
          startsAt: new Date(now),
          endsAt: new Date(now + 24 * 60 * 60_000),
          status: 'ACTIVE',
        },
      },
    },
  });
}

try {
  await main();
  process.stdout.write('Seed completed\n');
} catch (error) {
  process.stderr.write(`${String(error)}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
