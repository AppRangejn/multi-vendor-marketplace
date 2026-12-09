import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  ORDER_STATUS,
  PAYMENT_CANCEL_REASON,
  SELLER_ORDER_STATUS,
} from '#common/constants/index.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { StockService } from '#modules/products/services/stock.service.js';
import { OrdersRepository } from '../repositories/orders.repository.js';
import { SellerOrdersRepository } from '../repositories/seller-orders.repository.js';

@Injectable()
export class OrderPaymentService {
  private readonly logger = new Logger(OrderPaymentService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly sellerOrders: SellerOrdersRepository,
    private readonly stock: StockService,
    private readonly outbox: OutboxWriter,
  ) {}

  async markPaid(tx: PrismaTransactionClient, orderId: string): Promise<void> {
    await this.orders.lock(orderId, tx);
    const moved = await this.orders.transitionIfStatus(
      orderId,
      ORDER_STATUS.PENDING_PAYMENT,
      ORDER_STATUS.NEW,
      tx,
    );
    if (!moved) {
      this.logger.warn({ orderId }, 'Payment captured for a settled order');
      return;
    }
    await this.sellerOrders.transitionAllOfOrder(
      orderId,
      SELLER_ORDER_STATUS.PENDING_PAYMENT,
      { status: SELLER_ORDER_STATUS.NEW },
      tx,
    );

    const rows = await this.sellerOrders.findAllOfOrder(orderId, tx);
    await this.outbox.append(
      tx,
      rows.map((row) => ({
        type: DOMAIN_EVENT.SELLER_ORDER_CREATED,
        aggregateType: AGGREGATE.SELLER_ORDER,
        aggregateId: row.id,
        aggregateVersion: row.version,
        payload: {
          sellerOrderId: row.id,
          orderId,
          sellerId: row.sellerId,
          customerId: row.order.customerId,
          status: row.status,
          orderStatus: ORDER_STATUS.NEW,
          subtotal: row.subtotal,
          commissionAmount: row.commissionAmount,
          items: row.items.map((item) => ({
            sellerOrderItemId: item.id,
            productId: item.productId,
            quantity: item.quantity,
            amount: item.unitPrice * item.quantity,
            isAuctionWin: item.isAuctionWin,
          })),
        },
      })),
    );
    this.logger.log(
      { orderId, sellerOrders: rows.length },
      'Order paid, seller orders released',
    );
  }

  async markFailed(
    tx: PrismaTransactionClient,
    orderId: string,
  ): Promise<void> {
    await this.orders.lock(orderId, tx);
    const moved = await this.orders.transitionIfStatus(
      orderId,
      ORDER_STATUS.PENDING_PAYMENT,
      ORDER_STATUS.PAYMENT_FAILED,
      tx,
    );
    if (!moved) return;

    await this.sellerOrders.transitionAllOfOrder(
      orderId,
      SELLER_ORDER_STATUS.PENDING_PAYMENT,
      {
        status: SELLER_ORDER_STATUS.CANCELLED,
        cancelReason: PAYMENT_CANCEL_REASON,
        cancelledAt: new Date(),
        commissionAmount: 0,
      },
      tx,
    );
    const rows = await this.sellerOrders.findAllOfOrder(orderId, tx);
    const lines = rows.flatMap((row) =>
      row.items
        .filter((item) => !item.isAuctionWin)
        .map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
    );
    await this.stock.release(tx, lines);
    if (lines.length > 0) {
      await this.outbox.append(tx, {
        type: DOMAIN_EVENT.ORDER_PAYMENT_FAILED,
        aggregateType: AGGREGATE.ORDER,
        aggregateId: orderId,
        payload: {
          orderId,
          customerId: rows[0].order.customerId,
          items: lines,
        },
      });
    }
    this.logger.warn(
      { orderId },
      'Payment failed, order cancelled and restocked',
    );
  }
}
