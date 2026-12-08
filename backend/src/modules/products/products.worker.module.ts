import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { CatalogCacheHandler } from './handlers/catalog-cache.handler.js';

@Module({
  providers: [CatalogCacheHandler],
})
export class ProductsWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly cacheHandler: CatalogCacheHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.cacheHandler);
  }
}
