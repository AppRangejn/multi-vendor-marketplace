import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  ERROR_CODE,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import type { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import {
  ConflictStateException,
  EntityNotFoundException,
  ForbiddenActionException,
} from '#common/exceptions/app.exception.js';
import { isUniqueViolation } from '#common/utils/prisma-errors.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { ProductsRepository } from '#modules/products/repositories/products.repository.js';
import {
  type CreateReviewDto,
  ReviewDto,
  type ReviewListDto,
} from '../dto/review.dto.js';
import { ReviewsRepository } from '../repositories/reviews.repository.js';

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsRepository,
    private readonly products: ProductsRepository,
    private readonly outbox: OutboxWriter,
  ) {}

  async create(
    authorId: string,
    productId: string,
    dto: CreateReviewDto,
  ): Promise<ReviewDto> {
    const product = await this.requireProduct(productId);
    try {
      const review = await this.prisma.$transaction(async (tx) => {
        const item = await this.reviews.findReviewableItem(
          authorId,
          productId,
          tx,
        );
        if (!item) {
          throw new ForbiddenActionException(
            'Only buyers with a completed order for this product can review it',
            ERROR_CODE.REVIEW_NOT_ALLOWED,
          );
        }
        const created = await this.reviews.create(
          {
            productId,
            authorId,
            sellerOrderItemId: item.id,
            rating: dto.rating,
            text: dto.text ?? null,
          },
          tx,
        );
        await this.outbox.append(tx, {
          type: DOMAIN_EVENT.REVIEW_CREATED,
          aggregateType: AGGREGATE.REVIEW,
          aggregateId: created.id,
          payload: {
            reviewId: created.id,
            productId,
            sellerId: product.sellerId,
            authorId,
            rating: created.rating,
          },
        });
        return created;
      });
      this.logger.log(
        { reviewId: review.id, productId, rating: review.rating },
        'Review created',
      );
      return ReviewDto.from(review);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictStateException(
          ERROR_CODE.REVIEW_EXISTS,
          'You have already reviewed this product',
        );
      }
      throw error;
    }
  }

  async list(
    productId: string,
    query: PaginationQueryDto,
  ): Promise<ReviewListDto> {
    await this.requireProduct(productId);
    const { items, total } = await this.reviews.listForProduct(
      productId,
      query,
    );
    return paginate(
      items.map((review) => ReviewDto.from(review)),
      total,
      query,
    );
  }

  private async requireProduct(productId: string) {
    const product = await this.products.findById(productId);
    if (!product) throw new EntityNotFoundException('Product');
    return product;
  }
}
