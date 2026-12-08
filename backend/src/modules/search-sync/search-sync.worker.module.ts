import {
  Logger,
  Module,
  type OnApplicationBootstrap,
  type OnModuleInit,
} from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { CategoriesRepository } from '#modules/categories/repositories/categories.repository.js';
import { ProductsRepository } from '#modules/products/repositories/products.repository.js';
import { ProductIndexHandler } from './handlers/product-index.handler.js';
import { SearchIndexerService } from './services/search-indexer.service.js';

@Module({
  providers: [
    ProductsRepository,
    CategoriesRepository,
    SearchIndexerService,
    ProductIndexHandler,
  ],
  exports: [SearchIndexerService],
})
export class SearchSyncWorkerModule
  implements OnModuleInit, OnApplicationBootstrap
{
  private readonly logger = new Logger(SearchSyncWorkerModule.name);

  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly handler: ProductIndexHandler,
    private readonly indexer: SearchIndexerService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.handler);
  }

  onApplicationBootstrap(): void {
    this.indexer.reindexIfEmpty().catch((error: unknown) => {
      this.logger.warn(
        { err: error },
        'Initial search reindex skipped, search engine unavailable',
      );
    });
  }
}
