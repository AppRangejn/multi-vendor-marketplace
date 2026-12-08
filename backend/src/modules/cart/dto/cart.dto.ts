import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import {
  CART_ITEM_PROBLEM,
  type CartItemProblem,
  CHECKOUT_LIMITS,
  CURRENCY,
} from '#common/constants/index.js';

export class SetCartItemDto {
  @ApiProperty({ minimum: 1, maximum: CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM })
  @IsInt()
  @Min(1)
  @Max(CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM)
  quantity: number;
}

export class CartItemDto {
  @ApiProperty({ format: 'uuid' }) productId: string;
  @ApiProperty() title: string;
  @ApiProperty({ description: 'Current price in minor units' })
  unitPrice: number;
  @ApiProperty() quantity: number;
  @ApiProperty() lineTotal: number;
  @ApiProperty() availableStock: number;
  @ApiProperty({
    enum: Object.values(CART_ITEM_PROBLEM),
    nullable: true,
    type: String,
  })
  problem: CartItemProblem | null;
  @ApiProperty() addedAt: Date;
}

export class CartSellerGroupDto {
  @ApiProperty({ format: 'uuid' }) sellerId: string;
  @ApiProperty() storeName: string;
  @ApiProperty({ type: [CartItemDto] }) items: CartItemDto[];
  @ApiProperty({ description: 'Sum of purchasable lines' }) subtotal: number;
}

export class CartDto {
  @ApiProperty({ type: [CartSellerGroupDto] }) sellers: CartSellerGroupDto[];
  @ApiProperty() itemsCount: number;
  @ApiProperty() total: number;
  @ApiProperty({ example: CURRENCY }) currency: string;
  @ApiProperty({ description: 'True when every line can be checked out' })
  checkoutReady: boolean;
}
