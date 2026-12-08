import { ERROR_CODE, PRODUCT_TYPE } from '#common/constants/index.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { SellerProfilesRepository } from '#modules/sellers/repositories/seller-profiles.repository.js';
import type { CreateProductDto } from '../dto/product-input.dto.js';
import type {
  ProductsRepository,
  ProductWithDetails,
} from '../repositories/products.repository.js';
import type { ProductEvents } from './product-events.js';
import { ProductsService } from './products.service.js';

const product = (
  overrides: Partial<ProductWithDetails> = {},
): ProductWithDetails =>
  ({
    id: 'p1',
    sellerId: 's1',
    categoryId: 'c1',
    type: 'FIXED_PRICE',
    status: 'ACTIVE',
    title: 'Lamp',
    description: 'Desk lamp',
    price: 1000,
    stock: 5,
    version: 3,
    ratingAvg: 0,
    ratingCount: 0,
    moderationNote: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    auction: null,
    seller: { userId: 's1', storeName: 'Shop' },
    category: { id: 'c1', name: 'Home', slug: 'home' },
    ...overrides,
  }) as ProductWithDetails;

function setup(current: ProductWithDetails | null = product()) {
  const repo = {
    findOwned: vi.fn().mockResolvedValue(current),
    create: vi.fn((data: Record<string, unknown>) =>
      Promise.resolve(product(data as Partial<ProductWithDetails>)),
    ),
    updateIfVersion: vi.fn().mockResolvedValue(true),
    updateAuction: vi.fn(),
  };
  const tx = {
    category: { findUnique: vi.fn().mockResolvedValue({ id: 'c2' }) },
    product: { findUniqueOrThrow: vi.fn().mockResolvedValue(current) },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const sellers = { findApproved: vi.fn().mockResolvedValue({ userId: 's1' }) };
  const events = { changed: vi.fn() };
  const cache = { invalidateProduct: vi.fn() };
  const service = new ProductsService(
    prisma as unknown as PrismaService,
    repo as unknown as ProductsRepository,
    sellers as unknown as SellerProfilesRepository,
    events as unknown as ProductEvents,
    cache as unknown as CacheService,
  );
  return { service, repo, sellers, events, tx, cache };
}

const fixed = {
  type: PRODUCT_TYPE.FIXED_PRICE as CreateProductDto['type'],
  categoryId: 'c1',
  title: 'Lamp',
  description: 'Desk lamp',
  price: 1000 as number | undefined,
  stock: 5 as number | undefined,
};

const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString();

describe('ProductsService', () => {
  describe('create', () => {
    it('creates a fixed-price draft and publishes product.created', async () => {
      const { service, repo, events } = setup();
      await service.create('s1', fixed);
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ sellerId: 's1', price: 1000, stock: 5 }),
        expect.anything(),
      );
      expect(events.changed).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        'product.created',
      );
    });

    it('creates an auction lot with a single unit and starting price', async () => {
      const { service, repo } = setup();
      await service.create('s1', {
        ...fixed,
        type: PRODUCT_TYPE.AUCTION,
        price: undefined,
        stock: undefined,
        auction: { startPrice: 5000, bidStep: 500, endsAt: inOneHour() },
      });
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          stock: 1,
          auction: {
            create: expect.objectContaining({
              startPrice: 5000,
              currentPrice: 5000,
              bidStep: 500,
            }),
          },
        }),
        expect.anything(),
      );
    });

    it.each([
      ['fixed price without a price', { ...fixed, price: undefined }],
      [
        'fixed price with auction terms',
        {
          ...fixed,
          auction: { startPrice: 1, bidStep: 100, endsAt: inOneHour() },
        },
      ],
      [
        'auction without terms',
        {
          ...fixed,
          type: PRODUCT_TYPE.AUCTION,
          price: undefined,
          stock: undefined,
        },
      ],
      [
        'auction with a fixed price',
        {
          ...fixed,
          type: PRODUCT_TYPE.AUCTION,
          auction: { startPrice: 1, bidStep: 100, endsAt: inOneHour() },
        },
      ],
    ])('rejects %s', async (_, dto) => {
      const { service, repo } = setup();
      await expect(
        service.create('s1', dto as CreateProductDto),
      ).rejects.toMatchObject({
        code: ERROR_CODE.PRODUCT_TYPE_MISMATCH,
      });
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('requires an approved seller profile', async () => {
      const { service, sellers } = setup();
      sellers.findApproved.mockResolvedValue(null);
      await expect(service.create('s1', fixed)).rejects.toMatchObject({
        code: ERROR_CODE.SELLER_NOT_APPROVED,
      });
    });
  });

  describe('update', () => {
    it('sends a live product back to moderation when its content changes', async () => {
      const { service, repo } = setup();
      await service.update('s1', 'p1', { version: 3, title: 'New lamp' });
      expect(repo.updateIfVersion).toHaveBeenCalledWith(
        'p1',
        3,
        expect.anything(),
        expect.objectContaining({
          status: 'PENDING_MODERATION',
          moderationNote: null,
        }),
        expect.anything(),
      );
    });

    it('keeps a live product live for price and stock changes', async () => {
      const { service, repo, events, cache } = setup();
      await service.update('s1', 'p1', { version: 3, price: 900, stock: 0 });
      expect(cache.invalidateProduct).toHaveBeenCalledWith('p1');
      expect(repo.updateIfVersion).toHaveBeenCalledWith(
        'p1',
        3,
        expect.anything(),
        expect.objectContaining({ status: 'ACTIVE', price: 900, stock: 0 }),
        expect.anything(),
      );
      expect(events.changed).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        'product.updated',
        expect.objectContaining({ stock: 5 }),
      );
    });

    it('rejects an edit based on a stale version', async () => {
      const { service, repo } = setup();
      await expect(
        service.update('s1', 'p1', { version: 2, price: 900 }),
      ).rejects.toMatchObject({
        code: ERROR_CODE.STALE_VERSION,
        details: { currentVersion: 3 },
      });
      expect(repo.updateIfVersion).not.toHaveBeenCalled();
    });

    it('reports a lost race on the conditional update as a stale version', async () => {
      const { service, repo } = setup();
      repo.updateIfVersion.mockResolvedValue(false);
      await expect(
        service.update('s1', 'p1', { version: 3, price: 900 }),
      ).rejects.toMatchObject({ code: ERROR_CODE.STALE_VERSION });
    });

    it('hides products of other sellers behind a 404', async () => {
      const { service } = setup(null);
      await expect(
        service.update('s2', 'p1', { version: 3, price: 1 }),
      ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
    });

    it('freezes a product under moderation', async () => {
      const { service } = setup(product({ status: 'PENDING_MODERATION' }));
      await expect(
        service.update('s1', 'p1', { version: 3, price: 1 }),
      ).rejects.toMatchObject({ code: ERROR_CODE.PRODUCT_NOT_EDITABLE });
    });

    it('locks auction terms once the lot is live', async () => {
      const { service, repo } = setup(
        product({
          type: 'AUCTION',
          auction: { status: 'ACTIVE' } as ProductWithDetails['auction'],
        }),
      );
      await expect(
        service.update('s1', 'p1', { version: 3, auction: { bidStep: 1000 } }),
      ).rejects.toMatchObject({ code: ERROR_CODE.AUCTION_LOCKED });
      expect(repo.updateAuction).not.toHaveBeenCalled();
    });
  });

  describe('lifecycle', () => {
    it('refuses to archive an auction with live bidding', async () => {
      const { service } = setup(
        product({
          type: 'AUCTION',
          auction: {
            status: 'ACTIVE',
            bidsCount: 2,
          } as ProductWithDetails['auction'],
        }),
      );
      await expect(service.archive('s1', 'p1')).rejects.toMatchObject({
        code: ERROR_CODE.AUCTION_LOCKED,
      });
    });

    it('soft-deletes and publishes product.deleted', async () => {
      const { service, repo, events } = setup();
      await service.remove('s1', 'p1');
      expect(repo.updateIfVersion).toHaveBeenCalledWith(
        'p1',
        3,
        ['ACTIVE'],
        expect.objectContaining({
          deletedAt: expect.any(Date),
          status: 'ARCHIVED',
        }),
        expect.anything(),
      );
      expect(events.changed).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        'product.deleted',
        expect.anything(),
      );
    });

    it('rejects submitting an already active product', async () => {
      const { service } = setup();
      await expect(service.submit('s1', 'p1')).rejects.toMatchObject({
        code: ERROR_CODE.INVALID_STATUS_TRANSITION,
      });
    });
  });
});
