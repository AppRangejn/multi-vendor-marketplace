import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  ERROR_CODE,
  SELLER_ORDER_AUTO_COMPLETE,
  SELLER_ORDER_COMPLETED_BY,
  SELLER_ORDER_STATUS,
} from '#common/constants/index.js';
import {
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import type { Env } from '#config/env.schema.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { OrdersRepository } from '../repositories/orders.repository.js';
import { SellerOrdersRepository } from '../repositories/seller-orders.repository.js';
import {
  aggregateOrderStatus,
  assertSellerOrderTransition,
} from './order-status.js';

const DAY_MS = 86_400_000;
const SHIPPED_ONLY = [SELLER_ORDER_STATUS.SHIPPED] as const;

type Completer =
  | {
      by: typeof SELLER_ORDER_COMPLETED_BY.CUSTOMER;
      customerId: string;
      orderId: string;
    }
  | { by: typeof SELLER_ORDER_COMPLETED_BY.AUTO; shippedBefore: Date };

@Injectable()
export class SellerOrderCompletionService {
  private readonly logger = new Logger(SellerOrderCompletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sellerOrders: SellerOrdersRepository,
    private readonly orders: OrdersRepository,
    private readonly outbox: OutboxWriter,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get autoCompleteAfterMs(): number {
    return (
      this.config.get('ORDER_AUTO_COMPLETE_DAYS', { infer: true }) * DAY_MS
    );
  }

  confirmReceipt(
    customerId: string,
    orderId: string,
    sellerOrderId: string,
  ): Promise<void> {
    return this.complete(sellerOrderId, {
      by: SELLER_ORDER_COMPLETED_BY.CUSTOMER,
      customerId,
      orderId,
    });
  }

  async completeOverdue(now = new Date()): Promise<number> {
    const shippedBefore = new Date(now.getTime() - this.autoCompleteAfterMs);
    let completed = 0;
    for (;;) {
      const ids = await this.sellerOrders.findShippedBefore(
        shippedBefore,
        SELLER_ORDER_AUTO_COMPLETE.BATCH_SIZE,
      );
      let completedInBatch = 0;
      for (const id of ids) {
        try {
          await this.complete(id, {
            by: SELLER_ORDER_COMPLETED_BY.AUTO,
            shippedBefore,
          });
          completedInBatch += 1;
        } catch (error) {
          if (!(error instanceof ConflictStateException)) throw error;
        }
      }
      completed += completedInBatch;
      if (
        ids.length < SELLER_ORDER_AUTO_COMPLETE.BATCH_SIZE ||
        completedInBatch === 0
      ) {
        break;
      }
    }
    if (completed > 0) {
      this.logger.log({ completed }, 'Overdue seller orders auto-completed');
    }
    return completed;
  }

  private async complete(id: string, completer: Completer): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.sellerOrders.findById(id, tx);
      if (
        !current ||
        (completer.by === SELLER_ORDER_COMPLETED_BY.CUSTOMER &&
          (current.order.customerId !== completer.customerId ||
            current.orderId !== completer.orderId))
      ) {
        throw new EntityNotFoundException('Seller order');
      }
      assertSellerOrderTransition(
        current.status,
        SELLER_ORDER_STATUS.COMPLETED,
        SHIPPED_ONLY,
      );
      if (
        completer.by === SELLER_ORDER_COMPLETED_BY.AUTO &&
        (!current.shippedAt || current.shippedAt > completer.shippedBefore)
      ) {
        throw new ConflictStateException(
          ERROR_CODE.CONFLICT,
          'Seller order is not overdue yet',
        );
      }

      await this.orders.lock(current.orderId, tx);
      const updated = await this.sellerOrders.transitionIfCurrent(
        current,
        { status: SELLER_ORDER_STATUS.COMPLETED, completedAt: new Date() },
        tx,
      );
      if (!updated) {
        throw new ConflictStateException(
          ERROR_CODE.CONFLICT,
          'Seller order was changed concurrently, reload and retry',
        );
      }
      const orderStatus = aggregateOrderStatus(
        await this.sellerOrders.statusesOf(updated.orderId, tx),
      );
      await this.orders.updateStatus(updated.orderId, orderStatus, false, tx);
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
          to: SELLER_ORDER_STATUS.COMPLETED,
          orderStatus,
          completedBy: completer.by,
        },
      });
    });
  }
}
