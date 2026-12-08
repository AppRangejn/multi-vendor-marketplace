import { Module } from '@nestjs/common';
import { CategoriesModule } from '#modules/categories/categories.module.js';
import { SellersModule } from '#modules/sellers/sellers.module.js';
import { AdminProductsController } from './controllers/admin-products.controller.js';
import { CatalogController } from './controllers/catalog.controller.js';
import { SellerProductsController } from './controllers/seller-products.controller.js';
import { ProductsRepository } from './repositories/products.repository.js';
import { CatalogService } from './services/catalog.service.js';
import { ProductEvents } from './services/product-events.js';
import { ProductModerationService } from './services/product-moderation.service.js';
import { ProductsService } from './services/products.service.js';
import { StockService } from './services/stock.service.js';

@Module({
  imports: [SellersModule, CategoriesModule],
  controllers: [
    CatalogController,
    SellerProductsController,
    AdminProductsController,
  ],
  providers: [
    ProductsRepository,
    ProductEvents,
    ProductsService,
    ProductModerationService,
    CatalogService,
    StockService,
  ],
  exports: [ProductsRepository, CatalogService, StockService],
})
export class ProductsModule {}
