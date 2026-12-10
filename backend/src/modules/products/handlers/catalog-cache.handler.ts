import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';

@Injectable()
export class CatalogCacheHandler implements DomainEventHandler {
  readonly consumer = 'cache.catalog';
  readonly queue = QUEUE.CACHE_INVALIDATION;
  readonly events = [
    DOMAIN_EVENT.PRODUCT_CREATED,
    DOMAIN_EVENT.PRODUCT_UPDATED,
    DOMAIN_EVENT.PRODUCT_DELETED,
    DOMAIN_EVENT.PRODUCT_STOCK_CHANGED,
    DOMAIN_EVENT.AUCTION_BID_PLACED,
    DOMAIN_EVENT.AUCTION_WON,
    DOMAIN_EVENT.AUCTION_UNSOLD,
    DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED,
    DOMAIN_EVENT.AUCTION_RELISTED,
    DOMAIN_EVENT.CATEGORY_CHANGED,
  ];

  constructor(private readonly cache: CacheService) {}

  handle(event: DomainEvent): Promise<void> {
    return event.type === DOMAIN_EVENT.CATEGORY_CHANGED
      ? this.cache.invalidateCategories()
      : this.cache.invalidateProduct(event.aggregateId);
  }
}
