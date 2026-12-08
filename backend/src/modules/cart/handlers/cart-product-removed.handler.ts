import { Injectable, Logger } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { CartRepository } from '../repositories/cart.repository.js';

@Injectable()
export class CartProductRemovedHandler implements DomainEventHandler {
  private readonly logger = new Logger(CartProductRemovedHandler.name);
  readonly consumer = 'cart.product-removed';
  readonly queue = QUEUE.CART;
  readonly events = [DOMAIN_EVENT.PRODUCT_DELETED];

  constructor(private readonly carts: CartRepository) {}

  async handle(event: DomainEvent): Promise<void> {
    const removed = await this.carts.removeProductFromAllCarts(
      event.aggregateId,
    );
    if (removed > 0) {
      this.logger.log(
        { productId: event.aggregateId, removed },
        'Removed deleted product from carts',
      );
    }
  }
}
