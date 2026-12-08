import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { REVIEW_RULES } from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import type { Review } from '#generated/prisma/client.js';

const trimToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreateReviewDto {
  @ApiProperty({
    minimum: REVIEW_RULES.MIN_RATING,
    maximum: REVIEW_RULES.MAX_RATING,
  })
  @IsInt()
  @Min(REVIEW_RULES.MIN_RATING)
  @Max(REVIEW_RULES.MAX_RATING)
  rating: number;

  @ApiPropertyOptional({ maxLength: REVIEW_RULES.TEXT_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(REVIEW_RULES.TEXT_MAX_LENGTH)
  text?: string | null;
}

export class ReviewAuthorDto {
  @ApiProperty({ example: 'J***' }) displayName: string;
}

export class ReviewDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'uuid' }) productId: string;
  @ApiProperty() rating: number;
  @ApiProperty({ nullable: true, type: String }) text: string | null;
  @ApiProperty({ type: ReviewAuthorDto }) author: ReviewAuthorDto;
  @ApiProperty({ description: 'Always true: only buyers can review' })
  verifiedPurchase: boolean;
  @ApiProperty() createdAt: Date;

  static from(review: Review & { author: { name: string } }): ReviewDto {
    return {
      id: review.id,
      productId: review.productId,
      rating: review.rating,
      text: review.text,
      author: {
        displayName: `${review.author.name.charAt(0).toUpperCase()}***`,
      },
      verifiedPurchase: true,
      createdAt: review.createdAt,
    };
  }
}

export class ReviewListDto {
  @ApiProperty({ type: [ReviewDto] }) items: ReviewDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
