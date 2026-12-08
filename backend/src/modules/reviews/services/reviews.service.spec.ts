import { ERROR_CODE } from '#common/constants/index.js';
import { Prisma } from '#generated/prisma/client.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { ProductsRepository } from '#modules/products/repositories/products.repository.js';
import type { ReviewsRepository } from '../repositories/reviews.repository.js';
import { ReviewsService } from './reviews.service.js';

function setup() {
  const prisma = {
    $transaction: vi.fn((work: (client: unknown) => unknown) => work({})),
  };
  const reviews = {
    findReviewableItem: vi.fn().mockResolvedValue({ id: 'item-1' }),
    create: vi.fn((data: Record<string, unknown>) =>
      Promise.resolve({
        id: 'r-1',
        createdAt: new Date(),
        author: { name: 'jane' },
        ...data,
      }),
    ),
    listForProduct: vi.fn(),
  };
  const products = {
    findById: vi.fn().mockResolvedValue({ id: 'p-1', sellerId: 'seller' }),
  };
  const outbox = { append: vi.fn().mockResolvedValue(undefined) };
  const service = new ReviewsService(
    prisma as unknown as PrismaService,
    reviews as unknown as ReviewsRepository,
    products as unknown as ProductsRepository,
    outbox as unknown as OutboxWriter,
  );
  return { service, reviews, products, outbox };
}

describe('ReviewsService.create', () => {
  it('ties the review to a purchased item and emits review.created', async () => {
    const { service, reviews, outbox } = setup();
    const review = await service.create('buyer', 'p-1', { rating: 5 });
    expect(reviews.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sellerOrderItemId: 'item-1',
        authorId: 'buyer',
        text: null,
      }),
      expect.anything(),
    );
    expect(review).toMatchObject({
      rating: 5,
      verifiedPurchase: true,
      author: { displayName: 'J***' },
    });
    expect(outbox.append).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        type: 'review.created',
        payload: expect.objectContaining({ productId: 'p-1', rating: 5 }),
      }),
    );
  });

  it('refuses customers without a completed purchase', async () => {
    const { service, reviews, outbox } = setup();
    reviews.findReviewableItem.mockResolvedValue(undefined);
    await expect(
      service.create('buyer', 'p-1', { rating: 4 }),
    ).rejects.toMatchObject({ code: ERROR_CODE.REVIEW_NOT_ALLOWED });
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('maps a duplicate review to REVIEW_EXISTS', async () => {
    const { service, reviews } = setup();
    reviews.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.create('buyer', 'p-1', { rating: 4 }),
    ).rejects.toMatchObject({ code: ERROR_CODE.REVIEW_EXISTS });
  });

  it('returns 404 for unknown products', async () => {
    const { service, products } = setup();
    products.findById.mockResolvedValue(null);
    await expect(
      service.create('buyer', 'p-1', { rating: 4 }),
    ).rejects.toMatchObject({ code: ERROR_CODE.NOT_FOUND });
  });
});
