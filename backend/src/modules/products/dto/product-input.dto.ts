import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AUCTION_RULES,
  PRODUCT_LIMITS,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
  type ProductStatus,
  type ProductType,
} from '#common/constants/index.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AuctionTermsDto {
  @ApiProperty({ description: 'Minor units (kopiyky)', minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(PRODUCT_LIMITS.MAX_PRICE)
  startPrice: number;

  @ApiProperty({ minimum: AUCTION_RULES.MIN_BID_STEP })
  @IsInt()
  @Min(AUCTION_RULES.MIN_BID_STEP)
  @Max(PRODUCT_LIMITS.MAX_PRICE)
  bidStep: number;

  @ApiPropertyOptional({ format: 'date-time', description: 'Defaults to now' })
  @IsOptional()
  @IsDateString({ strict: true })
  startsAt?: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString({ strict: true })
  endsAt: string;
}

export class UpdateAuctionTermsDto extends PartialType(AuctionTermsDto) {}

class ProductContentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  categoryId: string;

  @ApiProperty({ maxLength: PRODUCT_LIMITS.TITLE_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, PRODUCT_LIMITS.TITLE_MAX_LENGTH)
  title: string;

  @ApiProperty({ maxLength: PRODUCT_LIMITS.DESCRIPTION_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, PRODUCT_LIMITS.DESCRIPTION_MAX_LENGTH)
  description: string;

  @ApiPropertyOptional({
    description: 'Minor units (kopiyky); required for FIXED_PRICE',
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(PRODUCT_LIMITS.MAX_PRICE)
  price?: number;

  @ApiPropertyOptional({ minimum: 0, description: 'FIXED_PRICE only' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(PRODUCT_LIMITS.MAX_STOCK)
  stock?: number;
}

export class CreateProductDto extends ProductContentDto {
  @ApiProperty({ enum: Object.values(PRODUCT_TYPE) })
  @IsIn(Object.values(PRODUCT_TYPE))
  type: ProductType;

  @ApiPropertyOptional({ type: AuctionTermsDto, description: 'AUCTION only' })
  @IsOptional()
  @ValidateNested()
  @Type(() => AuctionTermsDto)
  auction?: AuctionTermsDto;
}

export class UpdateProductDto extends PartialType(ProductContentDto) {
  @ApiProperty({ minimum: 1, description: 'Version the edit is based on' })
  @IsInt()
  @Min(1)
  version: number;

  @ApiPropertyOptional({ type: UpdateAuctionTermsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateAuctionTermsDto)
  auction?: UpdateAuctionTermsDto;
}

export class ProductStatusQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(PRODUCT_STATUS) })
  @IsOptional()
  @IsIn(Object.values(PRODUCT_STATUS))
  status?: ProductStatus;
}

export class RejectProductDto {
  @ApiProperty({ maxLength: PRODUCT_LIMITS.MODERATION_NOTE_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, PRODUCT_LIMITS.MODERATION_NOTE_MAX_LENGTH)
  note: string;
}
