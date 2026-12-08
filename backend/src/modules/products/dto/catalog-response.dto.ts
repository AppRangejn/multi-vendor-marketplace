import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import { PublicProductDto } from './product-response.dto.js';

export class CatalogFacetsDto {
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  categoryId: Record<string, number>;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  sellerId: Record<string, number>;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  type: Record<string, number>;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  inStock: Record<string, number>;
}

export class CatalogPageDto {
  @ApiProperty({ type: [PublicProductDto] }) items: PublicProductDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
  @ApiProperty({ type: CatalogFacetsDto }) facets: CatalogFacetsDto;
  @ApiProperty({
    description:
      'True when served by the database fallback instead of the search engine',
  })
  degraded: boolean;
}
