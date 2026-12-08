import { Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT,
  type DomainEventType,
  QUEUE,
} from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { SearchIndexerService } from '../services/search-indexer.service.js';

const PRODUCT_EVENTS: readonly DomainEventType[] = [
  DOMAIN_EVENT.PRODUCT_CREATED,
  DOMAIN_EVENT.PRODUCT_UPDATED,
  DOMAIN_EVENT.PRODUCT_DELETED,
  DOMAIN_EVENT.PRODUCT_STOCK_CHANGED,
  DOMAIN_EVENT.AUCTION_BID_PLACED,
  DOMAIN_EVENT.AUCTION_UNSOLD,
  DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED,
  DOMAIN_EVENT.AUCTION_RELISTED,
];

@Injectable()
export class ProductIndexHandler implements DomainEventHandler {
  readonly consumer = 'search-sync.products';
  readonly queue = QUEUE.SEARCH_SYNC;
  readonly events = [...PRODUCT_EVENTS, DOMAIN_EVENT.CATEGORY_CHANGED];

  constructor(private readonly indexer: SearchIndexerService) {}

  handle(event: DomainEvent): Promise<void> {
    if (event.type === DOMAIN_EVENT.CATEGORY_CHANGED) {
      return this.indexer.syncCategorySubtree(event.aggregateId);
    }
    return this.indexer.syncProducts([event.aggregateId]);
  }
}
