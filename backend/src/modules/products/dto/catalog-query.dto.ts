import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PRODUCT_LIMITS,
  PRODUCT_TYPE,
  type ProductType,
  SEARCH_LIMITS,
  SEARCH_SORT,
  type SearchSort,
} from '#common/constants/index.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class CatalogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    minimum: 0,
    maximum: SEARCH_LIMITS.MAX_TOTAL_HITS - 1,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Max(SEARCH_LIMITS.MAX_TOTAL_HITS - 1)
  declare offset: number;

  @ApiPropertyOptional({ maxLength: SEARCH_LIMITS.QUERY_MAX_LENGTH })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(SEARCH_LIMITS.QUERY_MAX_LENGTH)
  q?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Includes subcategories',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sellerId?: string;

  @ApiPropertyOptional({ enum: Object.values(PRODUCT_TYPE) })
  @IsOptional()
  @IsIn(Object.values(PRODUCT_TYPE))
  type?: ProductType;

  @ApiPropertyOptional({ minimum: 0, description: 'Minor units' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(PRODUCT_LIMITS.MAX_PRICE)
  minPrice?: number;

  @ApiPropertyOptional({ minimum: 0, description: 'Minor units' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(PRODUCT_LIMITS.MAX_PRICE)
  maxPrice?: number;

  @ApiPropertyOptional({
    minimum: SEARCH_LIMITS.MIN_RATING,
    maximum: SEARCH_LIMITS.MAX_RATING,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(SEARCH_LIMITS.MIN_RATING)
  @Max(SEARCH_LIMITS.MAX_RATING)
  minRating?: number;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  inStock?: boolean;

  @ApiPropertyOptional({
    enum: Object.values(SEARCH_SORT),
    description: 'Defaults to relevance with a query, newest without one',
  })
  @IsOptional()
  @IsIn(Object.values(SEARCH_SORT))
  sort?: SearchSort;
}
