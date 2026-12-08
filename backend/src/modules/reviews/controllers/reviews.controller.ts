import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Public } from '#common/decorators/public.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  CreateReviewDto,
  ReviewDto,
  ReviewListDto,
} from '../dto/review.dto.js';
import { ReviewsService } from '../services/reviews.service.js';

@ApiTags('reviews')
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Controller('products/:productId/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @Get()
  @ApiOkResponse({ type: ReviewListDto })
  list(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<ReviewListDto> {
    return this.reviews.list(productId, query);
  }

  @Post()
  @ApiBearerAuth()
  @Roles(ROLE.CUSTOMER)
  @ApiCreatedResponse({ type: ReviewDto })
  @ApiForbiddenResponse({
    type: ApiErrorResponseDto,
    description: 'REVIEW_NOT_ALLOWED: no completed purchase',
  })
  @ApiConflictResponse({
    type: ApiErrorResponseDto,
    description: 'REVIEW_EXISTS',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateReviewDto,
  ): Promise<ReviewDto> {
    return this.reviews.create(user.id, productId, dto);
  }
}
