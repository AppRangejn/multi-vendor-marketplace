import { Controller, Get, Param } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '#common/decorators/public.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import {
  CategoryDetailsDto,
  CategoryTreeNodeDto,
} from '../dto/category-response.dto.js';
import { CategoriesService } from '../services/categories.service.js';

@ApiTags('categories')
@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOkResponse({ type: [CategoryTreeNodeDto] })
  tree(): Promise<CategoryTreeNodeDto[]> {
    return this.categories.tree();
  }

  @Get(':slug')
  @ApiOkResponse({ type: CategoryDetailsDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  details(@Param('slug') slug: string): Promise<CategoryDetailsDto> {
    return this.categories.details(slug);
  }
}
