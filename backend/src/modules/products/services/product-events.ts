import { Injectable } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  type DomainEventType,
} from '#common/constants/index.js';
import type { NewDomainEvent } from '#common/types/domain-event.interface.js';
import type { Product } from '#generated/prisma/client.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';

export interface StockChange {
  product: Product;
  previousStock: number;
}

const productEvent = (
  product: Product,
  type: DomainEventType,
  extra: Record<string, unknown> = {},
): NewDomainEvent => ({
  type,
  aggregateType: AGGREGATE.PRODUCT,
  aggregateId: product.id,
  aggregateVersion: product.version,
  payload: {
    productId: product.id,
    sellerId: product.sellerId,
    categoryId: product.categoryId,
    type: product.type,
    status: product.status,
    price: product.price,
    stock: product.stock,
    ...extra,
  },
});

@Injectable()
export class ProductEvents {
  constructor(private readonly outbox: OutboxWriter) {}

  changed(
    tx: PrismaTransactionClient,
    product: Product,
    type: DomainEventType,
    previous?: Product,
  ): Promise<void> {
    const events = [
      productEvent(
        product,
        type,
        previous ? { previousStatus: previous.status } : {},
      ),
    ];
    if (previous && previous.stock !== product.stock) {
      events.push(
        productEvent(product, DOMAIN_EVENT.PRODUCT_STOCK_CHANGED, {
          previousStock: previous.stock,
        }),
      );
    }
    return this.outbox.append(tx, events);
  }

  stockChanged(
    tx: PrismaTransactionClient,
    changes: readonly StockChange[],
  ): Promise<void> {
    return this.outbox.append(
      tx,
      changes.map(({ product, previousStock }) =>
        productEvent(product, DOMAIN_EVENT.PRODUCT_STOCK_CHANGED, {
          previousStock,
        }),
      ),
    );
  }
}
