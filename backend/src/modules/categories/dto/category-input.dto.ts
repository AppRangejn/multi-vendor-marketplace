import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { CATEGORY_LIMITS, SLUG_PATTERN } from '#common/constants/index.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const SLUG_MESSAGE = 'slug must be lowercase latin letters, digits and dashes';

export class CreateCategoryDto {
  @ApiProperty({
    maxLength: CATEGORY_LIMITS.NAME_MAX_LENGTH,
    example: 'Побутова техніка',
  })
  @Transform(trim)
  @IsString()
  @Length(1, CATEGORY_LIMITS.NAME_MAX_LENGTH)
  name: string;

  @ApiPropertyOptional({
    maxLength: CATEGORY_LIMITS.SLUG_MAX_LENGTH,
    description: 'Generated from the name when omitted',
    example: 'pobutova-tekhnika',
  })
  @IsOptional()
  @IsString()
  @Length(1, CATEGORY_LIMITS.SLUG_MAX_LENGTH)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: String })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ maxLength: CATEGORY_LIMITS.NAME_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, CATEGORY_LIMITS.NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ maxLength: CATEGORY_LIMITS.SLUG_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @Length(1, CATEGORY_LIMITS.SLUG_MAX_LENGTH)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    type: String,
    description: 'null moves the category to the root',
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  parentId?: string | null;
}
