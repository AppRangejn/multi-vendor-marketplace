import { Module } from '@nestjs/common';
import { ProductsModule } from '#modules/products/products.module.js';
import { ReviewsController } from './controllers/reviews.controller.js';
import { ReviewsRepository } from './repositories/reviews.repository.js';
import { ReviewsService } from './services/reviews.service.js';

@Module({
  imports: [ProductsModule],
  controllers: [ReviewsController],
  providers: [ReviewsRepository, ReviewsService],
})
export class ReviewsModule {}
