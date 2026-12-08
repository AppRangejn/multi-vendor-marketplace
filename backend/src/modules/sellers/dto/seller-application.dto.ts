import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import {
  SELLER_APPLICATION_STATUS,
  type SellerApplicationStatus,
  USER_LIMITS,
} from '#common/constants/index.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ApplySellerDto {
  @ApiProperty({
    minLength: USER_LIMITS.STORE_NAME_MIN_LENGTH,
    maxLength: USER_LIMITS.STORE_NAME_MAX_LENGTH,
    example: 'Gadget Hub',
  })
  @Transform(trim)
  @IsString()
  @Length(USER_LIMITS.STORE_NAME_MIN_LENGTH, USER_LIMITS.STORE_NAME_MAX_LENGTH)
  storeName: string;

  @ApiPropertyOptional({ maxLength: USER_LIMITS.STORE_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(USER_LIMITS.STORE_DESCRIPTION_MAX_LENGTH)
  description?: string;
}

export class RejectSellerDto {
  @ApiProperty({ maxLength: USER_LIMITS.REJECT_REASON_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, USER_LIMITS.REJECT_REASON_MAX_LENGTH)
  reason: string;
}

export class SellerApplicationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(SELLER_APPLICATION_STATUS) })
  @IsOptional()
  @IsIn(Object.values(SELLER_APPLICATION_STATUS))
  status?: SellerApplicationStatus;
}
