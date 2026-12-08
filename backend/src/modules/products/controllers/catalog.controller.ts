import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '#common/decorators/public.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { CatalogQueryDto } from '../dto/catalog-query.dto.js';
import { CatalogPageDto } from '../dto/catalog-response.dto.js';
import { PublicProductDto } from '../dto/product-response.dto.js';
import { CatalogService } from '../services/catalog.service.js';

@ApiTags('catalog')
@Public()
@Controller('products')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOkResponse({ type: CatalogPageDto })
  browse(@Query() query: CatalogQueryDto): Promise<CatalogPageDto> {
    return this.catalog.browse(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: PublicProductDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  product(@Param('id', ParseUUIDPipe) id: string): Promise<PublicProductDto> {
    return this.catalog.product(id);
  }

  @Get(':id/similar')
  @ApiOkResponse({ type: [PublicProductDto] })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  similar(@Param('id', ParseUUIDPipe) id: string): Promise<PublicProductDto[]> {
    return this.catalog.similar(id);
  }
}
