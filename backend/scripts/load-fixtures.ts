import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JwtService } from '@nestjs/jwt';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_NAME } from '../src/common/constants/app.constants.js';
import { AUTH } from '../src/common/constants/auth.constants.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const RESULTS_DIR = fileURLToPath(
  new URL('../../load-tests/results/', import.meta.url),
);
const DOMAIN = 'load.test';
const MARK = 'load-test';
const TOKEN_TTL = '2h';

const SCENARIO = {
  BIDDING: 'bidding',
  CHECKOUT: 'checkout',
} as const;
type Scenario = (typeof SCENARIO)[keyof typeof SCENARIO];

const SETTINGS = {
  bidding: { users: 200, startPrice: 10_000, bidStep: 100 },
  checkout: { users: 300, stock: 50, price: 2_500 },
} as const;

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? '' }),
});
const jwt = new JwtService({
  secret: process.env.JWT_ACCESS_SECRET ?? '',
  signOptions: {
    algorithm: AUTH.JWT_ALGORITHM,
    expiresIn: TOKEN_TTL,
    issuer: APP_NAME,
  },
});

const fixturePath = (scenario: Scenario) =>
  `${RESULTS_DIR}fixtures-${scenario}.json`;

async function clean(): Promise<void> {
  const users = { email: { endsWith: `@${DOMAIN}` } };
  await prisma.ledgerEntry.deleteMany({ where: { seller: { user: users } } });
  await prisma.payout.deleteMany({ where: { seller: { user: users } } });
  await prisma.order.deleteMany({ where: { customer: users } });
  await prisma.product.deleteMany({ where: { seller: { user: users } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: MARK } } });
  await prisma.user.deleteMany({ where: users });
}

async function createUsers(prefix: string, count: number) {
  await prisma.user.createMany({
    data: Array.from({ length: count }, (_, index) => ({
      email: `${prefix}${String(index).padStart(4, '0')}@${DOMAIN}`,
      name: `${prefix}${index}`,
      roles: ['CUSTOMER'],
    })),
  });
  const users = await prisma.user.findMany({
    where: { email: { startsWith: prefix, endsWith: `@${DOMAIN}` } },
    orderBy: { email: 'asc' },
  });
  return Promise.all(
    users.map(async (user) => ({
      id: user.id,
      token: await jwt.signAsync({
        sub: user.id,
        email: user.email,
        roles: user.roles,
      }),
    })),
  );
}

async function createSeller() {
  const seller = await prisma.user.create({
    data: {
      email: `seller@${DOMAIN}`,
      name: 'Load seller',
      roles: ['CUSTOMER', 'SELLER'],
      sellerProfile: {
        create: { storeName: `${MARK} store`, status: 'APPROVED' },
      },
    },
  });
  const category = await prisma.category.create({
    data: { name: 'Load test', slug: `${MARK}-cat` },
  });
  return { sellerId: seller.id, categoryId: category.id };
}

async function prepare(scenario: Scenario): Promise<void> {
  await clean();
  const { sellerId, categoryId } = await createSeller();
  mkdirSync(RESULTS_DIR, { recursive: true });

  if (scenario === SCENARIO.BIDDING) {
    const { users, startPrice, bidStep } = SETTINGS.bidding;
    const lot = await prisma.product.create({
      data: {
        sellerId,
        categoryId,
        type: 'AUCTION',
        status: 'ACTIVE',
        title: `${MARK} contested lot`,
        description: 'k6 fixture',
        stock: 1,
        auction: {
          create: {
            startPrice,
            bidStep,
            currentPrice: startPrice,
            status: 'ACTIVE',
            startsAt: new Date(Date.now() - 60_000),
            endsAt: new Date(Date.now() + 60 * 60_000),
          },
        },
      },
    });
    const bidders = await createUsers('bidder', users);
    writeFileSync(
      fixturePath(scenario),
      JSON.stringify({ auctionId: lot.id, startPrice, bidStep, bidders }),
    );
  } else {
    const { users, stock, price } = SETTINGS.checkout;
    const product = await prisma.product.create({
      data: {
        sellerId,
        categoryId,
        type: 'FIXED_PRICE',
        status: 'ACTIVE',
        title: `${MARK} scarce item`,
        description: 'k6 fixture',
        price,
        stock,
      },
    });
    const buyers = await createUsers('buyer', users);
    for (const buyer of buyers) {
      await prisma.cart.create({
        data: {
          userId: buyer.id,
          items: { create: { productId: product.id, quantity: 1 } },
        },
      });
    }
    writeFileSync(
      fixturePath(scenario),
      JSON.stringify({ productId: product.id, stock, price, buyers }),
    );
  }
  console.log(`Prepared ${scenario} fixtures in ${fixturePath(scenario)}`);
}

async function verifyBidding() {
  const lot = await prisma.product.findFirstOrThrow({
    where: { title: `${MARK} contested lot` },
    include: { auction: true },
  });
  const auction = lot.auction!;
  const bids = await prisma.bid.findMany({
    where: { auctionId: lot.id },
    orderBy: { amount: 'asc' },
  });
  const top = bids.at(-1);
  const stepViolations = bids.filter(
    (bid, index) =>
      index > 0 && bid.amount < bids[index - 1].amount + auction.bidStep,
  ).length;
  const checks = {
    bidsCountMatchesRows: auction.bidsCount === bids.length,
    currentPriceIsHighestBid: auction.currentPrice === (top?.amount ?? 0),
    leaderIsHighestBidder: auction.leadingBidderId === (top?.bidderId ?? null),
    everyBidBeatsPreviousByStep: stepViolations === 0,
  };
  return {
    acceptedBids: bids.length,
    finalPrice: auction.currentPrice,
    version: auction.version,
    checks,
  };
}

async function verifyCheckout() {
  const product = await prisma.product.findFirstOrThrow({
    where: { title: `${MARK} scarce item` },
  });
  const { stock } = SETTINGS.checkout;
  const sold = await prisma.sellerOrderItem.aggregate({
    where: { productId: product.id },
    _sum: { quantity: true },
    _count: { _all: true },
  });
  const orders = await prisma.order.count({
    where: { customer: { email: { endsWith: `@${DOMAIN}` } } },
  });
  const unitsSold = sold._sum.quantity ?? 0;
  const checks = {
    stockNeverNegative: product.stock >= 0,
    soldPlusLeftEqualsInitial: unitsSold + product.stock === stock,
    soldOutCompletely: product.stock === 0,
    oneOrderPerSoldUnit: orders === unitsSold,
  };
  return {
    initialStock: stock,
    unitsSold,
    stockLeft: product.stock,
    orders,
    checks,
  };
}

async function verify(scenario: Scenario): Promise<void> {
  const result =
    scenario === SCENARIO.BIDDING
      ? await verifyBidding()
      : await verifyCheckout();
  const ok = Object.values(result.checks).every(Boolean);
  writeFileSync(
    `${RESULTS_DIR}${scenario}-invariants.json`,
    JSON.stringify({ ...result, ok }, null, 2),
  );
  console.log(JSON.stringify({ scenario, ...result, ok }, null, 2));
  if (!ok) process.exitCode = 1;
}

async function main(): Promise<void> {
  const [command, scenario] = process.argv.slice(2);
  if (command === 'clean') return clean();
  if (!Object.values(SCENARIO).includes(scenario as Scenario)) {
    throw new Error(
      'Usage: load-fixtures <prepare|verify|clean> <bidding|checkout>',
    );
  }
  if (command === 'prepare') return prepare(scenario as Scenario);
  if (command === 'verify') return verify(scenario as Scenario);
  throw new Error(`Unknown command ${command}`);
}

await main().finally(() => prisma.$disconnect());
