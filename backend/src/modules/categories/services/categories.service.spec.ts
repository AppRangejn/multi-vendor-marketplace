import { ERROR_CODE } from '#common/constants/index.js';
import { Prisma, type Category } from '#generated/prisma/client.js';
import type { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { CategoriesRepository } from '../repositories/categories.repository.js';
import { CategoriesService } from './categories.service.js';

const category = (
  id: string,
  parentId: string | null = null,
  slug = id,
): Category => ({
  id,
  name: id,
  slug,
  parentId,
  createdAt: new Date(),
  updatedAt: new Date(),
});

function setup(existing: Category[]) {
  const repo = {
    lockTree: vi.fn(),
    findAll: vi.fn().mockResolvedValue(existing),
    create: vi.fn((data: Partial<Category>) =>
      Promise.resolve({ ...category('new'), ...data }),
    ),
    update: vi.fn((id: string, data: Partial<Category>) =>
      Promise.resolve({ ...existing.find((c) => c.id === id)!, ...data }),
    ),
    delete: vi.fn(),
    countProducts: vi.fn().mockResolvedValue(0),
  };
  const prisma = {
    $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn({})),
  };
  const outbox = { append: vi.fn() };
  const cache = { invalidateCategories: vi.fn(), getOrLoad: vi.fn() };
  const service = new CategoriesService(
    prisma as unknown as PrismaService,
    repo as unknown as CategoriesRepository,
    outbox as unknown as OutboxWriter,
    cache as unknown as CacheService,
  );
  return { service, repo, outbox, cache };
}

describe('CategoriesService', () => {
  it('generates a transliterated slug and publishes category.changed', async () => {
    const { service, repo, outbox, cache } = setup([]);
    await service.create({ name: 'Побутова техніка' });

    expect(repo.lockTree).toHaveBeenCalled();
    expect(cache.invalidateCategories).toHaveBeenCalled();
    expect(repo.create).toHaveBeenCalledWith(
      { name: 'Побутова техніка', slug: 'pobutova-tekhnika', parentId: null },
      expect.anything(),
    );
    expect(outbox.append).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        type: 'category.changed',
        payload: expect.objectContaining({ action: 'created' }),
      }),
    );
  });

  it('suffixes a generated slug that is already taken', async () => {
    const { service, repo } = setup([
      category('a', null, 'knyhy'),
      category('b', null, 'knyhy-2'),
    ]);
    await service.create({ name: 'Книги' });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'knyhy-3' }),
      expect.anything(),
    );
  });

  it('rejects an explicit slug that is already taken', async () => {
    const { service } = setup([category('a', null, 'books')]);
    await expect(
      service.create({ name: 'Books', slug: 'books' }),
    ).rejects.toMatchObject({ code: ERROR_CODE.CATEGORY_SLUG_TAKEN });
  });

  it('refuses to nest deeper than the maximum depth', async () => {
    const { service } = setup([
      category('l1'),
      category('l2', 'l1'),
      category('l3', 'l2'),
    ]);
    await expect(
      service.create({ name: 'Too deep', parentId: 'l3' }),
    ).rejects.toMatchObject({ code: ERROR_CODE.CATEGORY_TOO_DEEP });
  });

  it('refuses to move a category under its own descendant', async () => {
    const { service } = setup([category('root'), category('child', 'root')]);
    await expect(
      service.update('root', { parentId: 'child' }),
    ).rejects.toMatchObject({ code: ERROR_CODE.CATEGORY_CYCLE });
  });

  it('counts the moved subtree height against the depth limit', async () => {
    const { service } = setup([
      category('a'),
      category('a1', 'a'),
      category('b'),
      category('b1', 'b'),
    ]);
    await expect(service.update('a', { parentId: 'b1' })).rejects.toMatchObject(
      { code: ERROR_CODE.CATEGORY_TOO_DEEP },
    );
  });

  it('moves a category to the root with parentId null', async () => {
    const { service, repo } = setup([category('a'), category('a1', 'a')]);
    await service.update('a1', { parentId: null });
    expect(repo.update).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ parentId: null }),
      expect.anything(),
    );
  });

  it('blocks deleting a category with subcategories', async () => {
    const { service, repo } = setup([category('a'), category('a1', 'a')]);
    await expect(service.remove('a')).rejects.toMatchObject({
      code: ERROR_CODE.CATEGORY_HAS_CHILDREN,
    });
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('blocks deleting a category with products', async () => {
    const { service, repo } = setup([category('a')]);
    repo.countProducts.mockResolvedValue(3);
    await expect(service.remove('a')).rejects.toMatchObject({
      code: ERROR_CODE.CATEGORY_HAS_PRODUCTS,
    });
  });

  it('maps a foreign key race on delete to CATEGORY_HAS_PRODUCTS', async () => {
    const { service, repo } = setup([category('a')]);
    repo.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('fk', {
        code: 'P2003',
        clientVersion: 'test',
      }),
    );
    await expect(service.remove('a')).rejects.toMatchObject({
      code: ERROR_CODE.CATEGORY_HAS_PRODUCTS,
    });
  });
});
