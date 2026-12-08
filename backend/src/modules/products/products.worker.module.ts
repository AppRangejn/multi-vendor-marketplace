import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { CatalogCacheHandler } from './handlers/catalog-cache.handler.js';
import { ProductRatingHandler } from './handlers/product-rating.handler.js';
import { ProductsRepository } from './repositories/products.repository.js';
import { ProductEvents } from './services/product-events.js';

@Module({
  providers: [
    ProductsRepository,
    ProductEvents,
    CatalogCacheHandler,
    ProductRatingHandler,
  ],
})
export class ProductsWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly cacheHandler: CatalogCacheHandler,
    private readonly ratingHandler: ProductRatingHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.cacheHandler);
    this.registry.register(this.ratingHandler);
  }
}
