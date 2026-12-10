import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  ERROR_CODE,
  REFUND_KIND,
  SELLER_CANCELLABLE_STATUSES,
  SELLER_ORDER_ACTION,
  SELLER_ORDER_COMPLETED_BY,
  SELLER_ORDER_STATUS,
  type SellerOrderStatus,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import {
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import type { Prisma } from '#generated/prisma/client.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { StockService } from '#modules/products/services/stock.service.js';
import {
  SELLER_VISIBLE_STATUSES,
  type SellerOrderListQueryDto,
} from '../dto/order-input.dto.js';
import {
  SellerOrderDto,
  type SellerOrderListDto,
} from '../dto/order-response.dto.js';
import { OrdersRepository } from '../repositories/orders.repository.js';
import {
  type SellerOrderWithDetails,
  SellerOrdersRepository,
} from '../repositories/seller-orders.repository.js';
import {
  aggregateOrderStatus,
  assertSellerOrderTransition,
} from './order-status.js';
import { RefundsService, remainingLines } from './refunds.service.js';

export type SellerOrderAction =
  (typeof SELLER_ORDER_ACTION)[keyof typeof SELLER_ORDER_ACTION];

interface TransitionResult {
  sellerOrder: SellerOrderDto;
  restockedProductIds: string[];
}

@Injectable()
export class SellerOrdersService {
  private readonly logger = new Logger(SellerOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sellerOrders: SellerOrdersRepository,
    private readonly orders: OrdersRepository,
    private readonly stock: StockService,
    private readonly refunds: RefundsService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
  ) {}

  async list(
    sellerId: string,
    query: SellerOrderListQueryDto,
  ): Promise<SellerOrderListDto> {
    const { items, total } = await this.sellerOrders.list(
      {
        sellerId,
        status: query.status ?? { in: [...SELLER_VISIBLE_STATUSES] },
      },
      query,
    );
    return paginate(
      items.map((row) => SellerOrderDto.fromDetails(row)),
      total,
      query,
    );
  }

  async get(sellerId: string, id: string): Promise<SellerOrderDto> {
    return SellerOrderDto.fromDetails(await this.requireOwned(sellerId, id));
  }

  async transition(
    sellerId: string,
    id: string,
    to: SellerOrderAction,
    reason?: string,
  ): Promise<SellerOrderDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await this.requireOwned(sellerId, id, tx);
      assertSellerOrderTransition(
        current.status,
        to,
        to === SELLER_ORDER_STATUS.CANCELLED
          ? SELLER_CANCELLABLE_STATUSES
          : undefined,
      );

      await this.orders.lock(current.orderId, tx);
      const updated = await this.sellerOrders.transitionIfCurrent(
        current,
        this.transitionData(to, reason),
        tx,
      );
      if (!updated) {
        throw new ConflictStateException(
          ERROR_CODE.CONFLICT,
          'Seller order was changed concurrently, reload and retry',
        );
      }

      let restockedProductIds: string[] = [];
      if (to === SELLER_ORDER_STATUS.CANCELLED) {
        restockedProductIds = await this.restock(updated, tx);
        await this.refunds.apply(tx, updated, remainingLines(updated), {
          kind: REFUND_KIND.CANCELLATION,
          reason: reason ?? '',
          restocked: true,
        });
      }
      const orderStatus = aggregateOrderStatus(
        await this.sellerOrders.statusesOf(updated.orderId, tx),
      );
      await this.orders.updateStatus(
        updated.orderId,
        orderStatus,
        to === SELLER_ORDER_STATUS.CANCELLED,
        tx,
      );
      await this.outbox.append(tx, {
        type: DOMAIN_EVENT.SELLER_ORDER_STATUS_CHANGED,
        aggregateType: AGGREGATE.SELLER_ORDER,
        aggregateId: updated.id,
        aggregateVersion: updated.version,
        payload: {
          sellerOrderId: updated.id,
          orderId: updated.orderId,
          sellerId,
          customerId: updated.order.customerId,
          from: current.status,
          to,
          orderStatus,
          ...(to === SELLER_ORDER_STATUS.COMPLETED
            ? { completedBy: SELLER_ORDER_COMPLETED_BY.SELLER }
            : {}),
          ...(reason ? { reason } : {}),
        },
      });
      return {
        sellerOrder: SellerOrderDto.fromDetails(
          await this.sellerOrders.reload(updated.id, tx),
        ),
        restockedProductIds,
      } satisfies TransitionResult;
    });

    this.logger.log(
      { sellerOrderId: id, sellerId, to },
      'Seller order status changed',
    );
    await this.cache.invalidateProducts(result.restockedProductIds);
    return result.sellerOrder;
  }

  private transitionData(
    to: SellerOrderStatus,
    reason?: string,
  ): Prisma.SellerOrderUncheckedUpdateManyInput {
    const now = new Date();
    switch (to) {
      case SELLER_ORDER_STATUS.SHIPPED:
        return { status: to, shippedAt: now };
      case SELLER_ORDER_STATUS.COMPLETED:
        return { status: to, completedAt: now };
      case SELLER_ORDER_STATUS.CANCELLED:
        return {
          status: to,
          cancelledAt: now,
          cancelReason: reason ?? null,
        };
      default:
        return { status: to };
    }
  }

  private restock(
    sellerOrder: SellerOrderWithDetails,
    tx: PrismaTransactionClient,
  ): Promise<string[]> {
    return this.stock.release(
      tx,
      sellerOrder.items
        .filter((item) => !item.isAuctionWin)
        .map((item) => ({
          productId: item.productId,
          quantity: item.quantity - item.refundedQuantity,
        })),
    );
  }

  private async requireOwned(
    sellerId: string,
    id: string,
    tx?: PrismaTransactionClient,
  ): Promise<SellerOrderWithDetails> {
    const row = await this.sellerOrders.findOwned(
      id,
      sellerId,
      SELLER_VISIBLE_STATUSES,
      tx,
    );
    if (!row) throw new EntityNotFoundException('Seller order');
    return row;
  }
}
