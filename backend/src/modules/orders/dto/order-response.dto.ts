import { ApiProperty } from '@nestjs/swagger';
import {
  ORDER_STATUS,
  type OrderStatus,
  SELLER_ORDER_STATUS,
  type SellerOrderStatus,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import type { SellerOrderItem } from '#generated/prisma/client.js';
import type { OrderWithDetails } from '../repositories/orders.repository.js';
import type { SellerOrderWithDetails } from '../repositories/seller-orders.repository.js';

type SellerOrderRow = OrderWithDetails['sellerOrders'][number];

export class OrderItemDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'uuid' }) productId: string;
  @ApiProperty() title: string;
  @ApiProperty({ description: 'Minor units' }) unitPrice: number;
  @ApiProperty() quantity: number;
  @ApiProperty() refundedQuantity: number;
  @ApiProperty() lineTotal: number;
  @ApiProperty() isAuctionWin: boolean;

  static from(item: SellerOrderItem): OrderItemDto {
    return {
      id: item.id,
      productId: item.productId,
      title: item.titleSnapshot,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      refundedQuantity: item.refundedQuantity,
      lineTotal: item.unitPrice * item.quantity,
      isAuctionWin: item.isAuctionWin,
    };
  }
}

class SellerOrderBaseDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: Object.values(SELLER_ORDER_STATUS) })
  status: SellerOrderStatus;
  @ApiProperty() subtotal: number;
  @ApiProperty() refundedAmount: number;
  @ApiProperty({ nullable: true, type: String }) cancelReason: string | null;
  @ApiProperty({ nullable: true, type: Date }) shippedAt: Date | null;
  @ApiProperty({ nullable: true, type: Date }) completedAt: Date | null;
  @ApiProperty({ nullable: true, type: Date }) cancelledAt: Date | null;
  @ApiProperty({ type: [OrderItemDto] }) items: OrderItemDto[];
}

const baseOf = (
  row: SellerOrderRow | SellerOrderWithDetails,
): SellerOrderBaseDto => ({
  id: row.id,
  status: row.status,
  subtotal: row.subtotal,
  refundedAmount: row.refundedAmount,
  cancelReason: row.cancelReason,
  shippedAt: row.shippedAt,
  completedAt: row.completedAt,
  cancelledAt: row.cancelledAt,
  items: row.items.map((item) => OrderItemDto.from(item)),
});

export class OrderSellerDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() storeName: string;
}

export class CustomerSellerOrderDto extends SellerOrderBaseDto {
  @ApiProperty({ type: OrderSellerDto }) seller: OrderSellerDto;
  @ApiProperty({
    nullable: true,
    type: Date,
    description:
      'When a shipped seller order is completed automatically unless the buyer confirms receipt earlier',
  })
  autoCompleteAt: Date | null;

  static from(
    row: SellerOrderRow,
    autoCompleteAfterMs?: number,
  ): CustomerSellerOrderDto {
    return Object.assign(baseOf(row), {
      seller: { id: row.seller.userId, storeName: row.seller.storeName },
      autoCompleteAt:
        row.status === SELLER_ORDER_STATUS.SHIPPED &&
        row.shippedAt &&
        autoCompleteAfterMs !== undefined
          ? new Date(row.shippedAt.getTime() + autoCompleteAfterMs)
          : null,
    });
  }
}

export class SellerOrderDto extends SellerOrderBaseDto {
  @ApiProperty({ format: 'uuid' }) orderId: string;
  @ApiProperty({ format: 'uuid' }) sellerId: string;
  @ApiProperty({ format: 'uuid' }) customerId: string;
  @ApiProperty() commissionBps: number;
  @ApiProperty({ description: 'Platform commission in minor units' })
  commissionAmount: number;
  @ApiProperty({ description: 'subtotal - refunded - commission' })
  netAmount: number;
  @ApiProperty() version: number;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static from(
    row: SellerOrderRow | SellerOrderWithDetails,
    customerId: string,
  ): SellerOrderDto {
    return Object.assign(baseOf(row), {
      orderId: row.orderId,
      sellerId: row.sellerId,
      customerId,
      commissionBps: row.commissionBps,
      commissionAmount: row.commissionAmount,
      netAmount: row.subtotal - row.refundedAmount - row.commissionAmount,
      version: row.version,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  static fromDetails(row: SellerOrderWithDetails): SellerOrderDto {
    return SellerOrderDto.from(row, row.order.customerId);
  }
}

class OrderBaseDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: Object.values(ORDER_STATUS) }) status: OrderStatus;
  @ApiProperty({ description: 'Minor units' }) totalAmount: number;
  @ApiProperty() refundedAmount: number;
  @ApiProperty() currency: string;
  @ApiProperty() hasCancellations: boolean;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}

const orderBaseOf = (order: OrderWithDetails): OrderBaseDto => ({
  id: order.id,
  status: order.status,
  totalAmount: order.totalAmount,
  refundedAmount: order.refundedAmount,
  currency: order.currency,
  hasCancellations: order.hasCancellations,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

export class OrderDto extends OrderBaseDto {
  @ApiProperty({ type: [CustomerSellerOrderDto] })
  sellerOrders: CustomerSellerOrderDto[];

  static from(order: OrderWithDetails, autoCompleteAfterMs?: number): OrderDto {
    return Object.assign(orderBaseOf(order), {
      sellerOrders: order.sellerOrders.map((row) =>
        CustomerSellerOrderDto.from(row, autoCompleteAfterMs),
      ),
    });
  }
}

export class AdminOrderDto extends OrderBaseDto {
  @ApiProperty({ format: 'uuid' }) customerId: string;
  @ApiProperty({ description: 'Sum of seller order commissions' })
  commissionTotal: number;
  @ApiProperty({ type: [SellerOrderDto] }) sellerOrders: SellerOrderDto[];

  static from(order: OrderWithDetails): AdminOrderDto {
    const sellerOrders = order.sellerOrders.map((row) =>
      SellerOrderDto.from(row, order.customerId),
    );
    return Object.assign(orderBaseOf(order), {
      customerId: order.customerId,
      commissionTotal: sellerOrders.reduce(
        (sum, row) => sum + row.commissionAmount,
        0,
      ),
      sellerOrders,
    });
  }
}

export class OrderListDto {
  @ApiProperty({ type: [OrderDto] }) items: OrderDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}

export class AdminOrderListDto {
  @ApiProperty({ type: [AdminOrderDto] }) items: AdminOrderDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}

export class SellerOrderListDto {
  @ApiProperty({ type: [SellerOrderDto] }) items: SellerOrderDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
