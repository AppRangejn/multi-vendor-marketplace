import { Injectable, Logger } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { ProductsRepository } from '../repositories/products.repository.js';
import { ProductEvents } from '../services/product-events.js';

interface ReviewCreatedPayload extends Record<string, unknown> {
  productId: string;
}

@Injectable()
export class ProductRatingHandler implements DomainEventHandler<ReviewCreatedPayload> {
  readonly consumer = 'products.rating';
  readonly queue = QUEUE.PRODUCTS;
  readonly events = [DOMAIN_EVENT.REVIEW_CREATED];
  private readonly logger = new Logger(ProductRatingHandler.name);

  constructor(
    private readonly inbox: InboxService,
    private readonly products: ProductsRepository,
    private readonly productEvents: ProductEvents,
  ) {}

  async handle(event: DomainEvent<ReviewCreatedPayload>): Promise<void> {
    const { productId } = event.payload;
    await this.inbox.processOnce(this.consumer, event, async (tx) => {
      const product = await this.products.recomputeRating(productId, tx);
      if (!product) return;
      await this.productEvents.changed(
        tx,
        product,
        DOMAIN_EVENT.PRODUCT_UPDATED,
      );
      this.logger.log(
        {
          productId,
          rating: Number(product.ratingAvg),
          ratingCount: product.ratingCount,
        },
        'Product rating recomputed',
      );
    });
  }
}
