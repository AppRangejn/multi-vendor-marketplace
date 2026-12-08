import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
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
  CHECKOUT_LIMITS,
  REFUND_LIMITS,
  ORDER_STATUS,
  type OrderStatus,
  SELLER_ORDER_STATUS,
  type SellerOrderStatus,
} from '#common/constants/index.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const SELLER_VISIBLE_STATUSES: readonly SellerOrderStatus[] =
  Object.values(SELLER_ORDER_STATUS).filter(
    (status) => status !== SELLER_ORDER_STATUS.PENDING_PAYMENT,
  );

export class CheckoutDto {
  @ApiPropertyOptional({
    minimum: 0,
    description:
      'Total the customer saw, in minor units; checkout fails with PRICE_CHANGED if it differs',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedTotal?: number;
}

export class OrderListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(ORDER_STATUS) })
  @IsOptional()
  @IsIn(Object.values(ORDER_STATUS))
  status?: OrderStatus;
}

export class SellerOrderListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SELLER_VISIBLE_STATUSES })
  @IsOptional()
  @IsIn(SELLER_VISIBLE_STATUSES)
  status?: SellerOrderStatus;
}

export class CancelSellerOrderDto {
  @ApiProperty({ maxLength: CHECKOUT_LIMITS.CANCEL_REASON_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, CHECKOUT_LIMITS.CANCEL_REASON_MAX_LENGTH)
  reason: string;
}

export class RefundLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  itemId: string;

  @ApiProperty({ minimum: 1, maximum: CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM })
  @IsInt()
  @Min(1)
  @Max(CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM)
  quantity: number;
}

export class RefundItemsDto {
  @ApiProperty({ type: [RefundLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(REFUND_LIMITS.MAX_LINES)
  @ArrayUnique((line: RefundLineDto) => line.itemId)
  @ValidateNested({ each: true })
  @Type(() => RefundLineDto)
  items: RefundLineDto[];

  @ApiProperty({ maxLength: REFUND_LIMITS.REASON_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, REFUND_LIMITS.REASON_MAX_LENGTH)
  reason: string;

  @ApiPropertyOptional({
    description:
      'Return refunded units to stock; always done for orders that have not shipped yet',
  })
  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}
