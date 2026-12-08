import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, ORDER_SOURCE } from '#common/constants/index.js';
import type {
  DomainEvent,
  EventPayload,
} from '#common/types/domain-event.interface.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { AnalyticsRepository } from '../repositories/analytics.repository.js';

interface SaleItem {
  productId: string;
  quantity: number;
  amount: number;
}

const amountOf = (payload: EventPayload, field: string): number =>
  typeof payload[field] === 'number' ? payload[field] : 0;

const itemsOf = (payload: EventPayload): SaleItem[] =>
  Array.isArray(payload.items) ? (payload.items as SaleItem[]) : [];

export const eventDay = (event: Pick<DomainEvent, 'occurredAt'>): string =>
  new Date(event.occurredAt).toISOString().slice(0, 10);

@Injectable()
export class AnalyticsProjectionService {
  constructor(private readonly analytics: AnalyticsRepository) {}

  async project(
    event: DomainEvent,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    const day = eventDay(event);
    const p = event.payload;
    switch (event.type) {
      case DOMAIN_EVENT.CART_CREATED:
        return this.analytics.addFunnel(day, { cartsCreated: 1 }, tx);

      case DOMAIN_EVENT.ORDER_PLACED:
        if (p.source === ORDER_SOURCE.AUCTION) return;
        return this.analytics.addFunnel(day, { ordersPlaced: 1 }, tx);

      case DOMAIN_EVENT.PAYMENT_CAPTURED: {
        const orderId = typeof p.orderId === 'string' ? p.orderId : undefined;
        if (
          !orderId ||
          (await this.analytics.orderHasAuctionWin(orderId, tx))
        ) {
          return;
        }
        return this.analytics.addFunnel(day, { ordersPaid: 1 }, tx);
      }

      case DOMAIN_EVENT.SELLER_ORDER_CREATED: {
        const sellerId = String(p.sellerId);
        const items = itemsOf(p);
        await this.analytics.addSellerSales(
          day,
          sellerId,
          {
            ordersCount: 1,
            unitsSold: items.reduce((sum, item) => sum + item.quantity, 0),
            grossAmount: amountOf(p, 'subtotal'),
            commissionAmount: amountOf(p, 'commissionAmount'),
          },
          tx,
        );
        for (const item of items) {
          await this.analytics.addProductSales(
            day,
            item.productId,
            sellerId,
            { unitsSold: item.quantity, grossAmount: item.amount },
            tx,
          );
        }
        return;
      }

      case DOMAIN_EVENT.SELLER_ORDER_REFUNDED: {
        const sellerId = String(p.sellerId);
        await this.analytics.addSellerSales(
          day,
          sellerId,
          {
            refundedAmount: amountOf(p, 'amount'),
            commissionAmount: -amountOf(p, 'commissionReversal'),
          },
          tx,
        );
        for (const item of itemsOf(p)) {
          await this.analytics.addProductSales(
            day,
            item.productId,
            sellerId,
            { unitsSold: -item.quantity, grossAmount: -item.amount },
            tx,
          );
        }
        return;
      }

      default:
        return;
    }
  }
}
