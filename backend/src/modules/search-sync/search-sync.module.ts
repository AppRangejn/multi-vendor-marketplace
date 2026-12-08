import { Module } from '@nestjs/common';
import { CategoriesModule } from '#modules/categories/categories.module.js';
import { ProductsModule } from '#modules/products/products.module.js';
import { AdminSearchController } from './controllers/admin-search.controller.js';
import { SearchIndexerService } from './services/search-indexer.service.js';

@Module({
  imports: [ProductsModule, CategoriesModule],
  controllers: [AdminSearchController],
  providers: [SearchIndexerService],
  exports: [SearchIndexerService],
})
export class SearchSyncModule {}
