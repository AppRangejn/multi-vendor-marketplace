import { Module } from '@nestjs/common';
import { AdminCategoriesController } from './controllers/admin-categories.controller.js';
import { CategoriesController } from './controllers/categories.controller.js';
import { CategoriesRepository } from './repositories/categories.repository.js';
import { CategoriesService } from './services/categories.service.js';

@Module({
  controllers: [CategoriesController, AdminCategoriesController],
  providers: [CategoriesRepository, CategoriesService],
  exports: [CategoriesRepository, CategoriesService],
})
export class CategoriesModule {}
