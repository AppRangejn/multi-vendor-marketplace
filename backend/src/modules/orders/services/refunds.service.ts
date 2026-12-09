import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  ERROR_CODE,
  IDEMPOTENCY,
  REFUND_KIND,
  REFUNDABLE_STATUSES,
  type RefundKind,
  SELLER_CANCELLABLE_STATUSES,
  SELLER_ORDER_STATUS,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import type { SellerOrderItem } from '#generated/prisma/client.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { CommissionService } from '#modules/payments-ledger/services/commission.service.js';
import { LedgerService } from '#modules/payments-ledger/services/ledger.service.js';
import { StockService } from '#modules/products/services/stock.service.js';
import {
  type RefundItemsDto,
  SELLER_VISIBLE_STATUSES,
} from '../dto/order-input.dto.js';
import { SellerOrderDto } from '../dto/order-response.dto.js';
import { OrdersRepository } from '../repositories/orders.repository.js';
import {
  type SellerOrderWithDetails,
  SellerOrdersRepository,
} from '../repositories/seller-orders.repository.js';
import {
  aggregateOrderStatus,
  assertSellerOrderTransition,
} from './order-status.js';

export interface RefundLine {
  item: SellerOrderItem;
  quantity: number;
}

export interface AppliedRefund {
  amount: number;
  commissionAmount: number;
}

export interface RefundOutcome {
  sellerOrder: SellerOrderDto;
  restockedProductIds: string[];
  amount: number;
}

export interface RefundRequest {
  kind: RefundKind;
  reason: string;
  restock?: boolean;
}

export interface AppliedRefundRequest {
  kind: RefundKind;
  reason: string;
  restocked: boolean;
}

export const remainingLines = (
  sellerOrder: SellerOrderWithDetails,
): RefundLine[] =>
  sellerOrder.items
    .map((item) => ({ item, quantity: item.quantity - item.refundedQuantity }))
    .filter((line) => line.quantity > 0);

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly sellerOrders: SellerOrdersRepository,
    private readonly orders: OrdersRepository,
    private readonly stock: StockService,
    private readonly ledger: LedgerService,
    private readonly commission: CommissionService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
  ) {}

  async refundItems(
    sellerId: string,
    sellerOrderId: string,
    dto: RefundItemsDto,
    idempotencyKey: string,
  ): Promise<SellerOrderDto> {
    const { value, replayed } = await this.idempotency.run(
      {
        userId: sellerId,
        scope: IDEMPOTENCY.SCOPE.REFUND,
        key: idempotencyKey,
        payload: { sellerOrderId, request: dto },
      },
      (tx) => this.refundInTransaction(tx, sellerId, sellerOrderId, dto),
    );
    if (!replayed) {
      await this.cache.invalidateProducts(value.restockedProductIds);
    }
    return value.sellerOrder;
  }

  async apply(
    tx: PrismaTransactionClient,
    sellerOrder: SellerOrderWithDetails,
    lines: readonly RefundLine[],
    request: AppliedRefundRequest,
  ): Promise<AppliedRefund> {
    const { kind, reason, restocked } = request;
    if (lines.length === 0) {
      return { amount: 0, commissionAmount: sellerOrder.commissionAmount };
    }
    for (const line of lines) {
      if (
        !(await this.sellerOrders.refundItem(line.item.id, line.quantity, tx))
      ) {
        throw this.exceedsQuantity(line);
      }
    }

    const amounts = lines.map((line) => ({
      sellerOrderItemId: line.item.id,
      amount: line.item.unitPrice * line.quantity,
    }));
    const amount = amounts.reduce((sum, line) => sum + line.amount, 0);
    const refundedAmount = sellerOrder.refundedAmount + amount;
    const commissionAmount = this.commission.calculate(
      sellerOrder.subtotal - refundedAmount,
      sellerOrder.commissionBps,
    );

    await this.sellerOrders.applyRefundTotals(
      sellerOrder.id,
      refundedAmount,
      commissionAmount,
      tx,
    );
    await this.orders.addRefunded(sellerOrder.orderId, amount, tx);
    await this.ledger.recordRefund(tx, {
      sellerId: sellerOrder.sellerId,
      sellerOrderId: sellerOrder.id,
      items: amounts,
      commissionReversal: sellerOrder.commissionAmount - commissionAmount,
    });
    await this.outbox.append(tx, {
      type: DOMAIN_EVENT.SELLER_ORDER_REFUNDED,
      aggregateType: AGGREGATE.SELLER_ORDER,
      aggregateId: sellerOrder.id,
      aggregateVersion: sellerOrder.version,
      payload: {
        sellerOrderId: sellerOrder.id,
        orderId: sellerOrder.orderId,
        sellerId: sellerOrder.sellerId,
        customerId: sellerOrder.order.customerId,
        kind,
        reason,
        restocked,
        amount,
        commissionAmount,
        commissionReversal: sellerOrder.commissionAmount - commissionAmount,
        items: lines.map((line) => ({
          itemId: line.item.id,
          productId: line.item.productId,
          quantity: line.quantity,
          amount: line.item.unitPrice * line.quantity,
          isAuctionWin: line.item.isAuctionWin,
        })),
      },
    });
    this.logger.log(
      { sellerOrderId: sellerOrder.id, amount, kind },
      'Seller order refunded',
    );
    return { amount, commissionAmount };
  }

  private async refundInTransaction(
    tx: PrismaTransactionClient,
    sellerId: string,
    sellerOrderId: string,
    dto: RefundItemsDto,
  ): Promise<RefundOutcome> {
    const found = await this.requireOwned(sellerId, sellerOrderId, tx);
    await this.orders.lock(found.orderId, tx);
    const current = await this.requireOwned(sellerId, sellerOrderId, tx);
    this.assertRefundable(current);

    return this.refundLocked(tx, current, this.linesFor(current, dto.items), {
      kind: REFUND_KIND.ITEMS,
      reason: dto.reason,
      restock: dto.restock,
    });
  }

  linesFor(
    sellerOrder: SellerOrderWithDetails,
    requested: readonly { itemId: string; quantity: number }[],
  ): RefundLine[] {
    return requested.map(({ itemId, quantity }) => {
      const item = sellerOrder.items.find((i) => i.id === itemId);
      if (!item) throw new EntityNotFoundException('Order item', { itemId });
      const line = { item, quantity };
      if (quantity > item.quantity - item.refundedQuantity) {
        throw this.exceedsQuantity(line);
      }
      return line;
    });
  }

  async refundLocked(
    tx: PrismaTransactionClient,
    current: SellerOrderWithDetails,
    lines: readonly RefundLine[],
    request: RefundRequest,
  ): Promise<RefundOutcome> {
    this.assertRefundable(current);
    const shouldRestock =
      SELLER_CANCELLABLE_STATUSES.includes(current.status) || !!request.restock;
    const { amount } = await this.apply(tx, current, lines, {
      kind: request.kind,
      reason: request.reason,
      restocked: shouldRestock,
    });
    const fullyRefunded = current.refundedAmount + amount === current.subtotal;
    if (fullyRefunded) {
      assertSellerOrderTransition(current.status, SELLER_ORDER_STATUS.REFUNDED);
    }
    const updated = await this.sellerOrders.transitionIfCurrent(
      current,
      fullyRefunded ? { status: SELLER_ORDER_STATUS.REFUNDED } : {},
      tx,
    );
    if (!updated) {
      throw new ConflictStateException(
        ERROR_CODE.CONFLICT,
        'Seller order was changed concurrently, reload and retry',
      );
    }

    const restockedProductIds = shouldRestock
      ? await this.stock.release(
          tx,
          lines
            .filter((line) => !line.item.isAuctionWin)
            .map((line) => ({
              productId: line.item.productId,
              quantity: line.quantity,
            })),
        )
      : [];

    const orderStatus = aggregateOrderStatus(
      await this.sellerOrders.statusesOf(current.orderId, tx),
    );
    await this.orders.updateStatus(current.orderId, orderStatus, false, tx);
    if (fullyRefunded) {
      await this.outbox.append(tx, {
        type: DOMAIN_EVENT.SELLER_ORDER_STATUS_CHANGED,
        aggregateType: AGGREGATE.SELLER_ORDER,
        aggregateId: updated.id,
        aggregateVersion: updated.version,
        payload: {
          sellerOrderId: updated.id,
          orderId: updated.orderId,
          sellerId: updated.sellerId,
          customerId: updated.order.customerId,
          from: current.status,
          to: SELLER_ORDER_STATUS.REFUNDED,
          orderStatus,
          reason: request.reason,
        },
      });
    }

    return {
      sellerOrder: SellerOrderDto.fromDetails(
        await this.sellerOrders.reload(updated.id, tx),
      ),
      restockedProductIds,
      amount,
    };
  }

  private assertRefundable(sellerOrder: SellerOrderWithDetails): void {
    if (!REFUNDABLE_STATUSES.includes(sellerOrder.status)) {
      throw new ConflictStateException(
        ERROR_CODE.INVALID_STATUS_TRANSITION,
        `A ${sellerOrder.status} seller order cannot be refunded`,
      );
    }
  }

  private exceedsQuantity(line: RefundLine): BusinessRuleException {
    return new BusinessRuleException(
      ERROR_CODE.REFUND_EXCEEDS_QUANTITY,
      'Refund quantity exceeds what is left on the order item',
      {
        itemId: line.item.id,
        requested: line.quantity,
        refundable: line.item.quantity - line.item.refundedQuantity,
      },
    );
  }

  private async requireOwned(
    sellerId: string,
    id: string,
    tx: PrismaTransactionClient,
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
