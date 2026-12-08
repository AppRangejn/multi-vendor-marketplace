import { Injectable } from '@nestjs/common';
import {
  ERROR_CODE,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
} from '#common/constants/index.js';
import { ConflictStateException } from '#common/exceptions/app.exception.js';
import type { Product } from '#generated/prisma/client.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { ProductEvents } from './product-events.js';

export interface StockLine {
  productId: string;
  quantity: number;
}

export const STOCK_SHORTAGE_REASON = {
  UNAVAILABLE: 'UNAVAILABLE',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
} as const;

export interface StockShortage {
  productId: string;
  requested: number;
  available: number;
  reason: (typeof STOCK_SHORTAGE_REASON)[keyof typeof STOCK_SHORTAGE_REASON];
}

const byProductId = (lines: readonly StockLine[]): StockLine[] =>
  [...lines].sort((a, b) => a.productId.localeCompare(b.productId));

@Injectable()
export class StockService {
  constructor(private readonly events: ProductEvents) {}

  async reserve(
    tx: PrismaTransactionClient,
    lines: readonly StockLine[],
  ): Promise<Map<string, Product>> {
    const reserved = new Map<string, Product>();
    const missing: StockLine[] = [];

    for (const line of byProductId(lines)) {
      const [product] = await tx.product.updateManyAndReturn({
        where: {
          id: line.productId,
          type: PRODUCT_TYPE.FIXED_PRICE,
          status: PRODUCT_STATUS.ACTIVE,
          deletedAt: null,
          stock: { gte: line.quantity },
        },
        data: {
          stock: { decrement: line.quantity },
          version: { increment: 1 },
        },
      });
      if (product) reserved.set(line.productId, product);
      else missing.push(line);
    }

    if (missing.length > 0) throw await this.shortage(tx, missing);

    await this.events.stockChanged(
      tx,
      lines.map((line) => {
        const product = reserved.get(line.productId)!;
        return { product, previousStock: product.stock + line.quantity };
      }),
    );
    return reserved;
  }

  async release(
    tx: PrismaTransactionClient,
    lines: readonly StockLine[],
  ): Promise<string[]> {
    const changes = [];
    for (const line of byProductId(lines)) {
      if (line.quantity <= 0) continue;
      const [product] = await tx.product.updateManyAndReturn({
        where: { id: line.productId },
        data: {
          stock: { increment: line.quantity },
          version: { increment: 1 },
        },
      });
      if (product) {
        changes.push({ product, previousStock: product.stock - line.quantity });
      }
    }
    await this.events.stockChanged(tx, changes);
    return changes.map(({ product }) => product.id);
  }

  private async shortage(
    tx: PrismaTransactionClient,
    missing: StockLine[],
  ): Promise<ConflictStateException> {
    const current = await tx.product.findMany({
      where: { id: { in: missing.map((line) => line.productId) } },
    });
    const byId = new Map(current.map((product) => [product.id, product]));
    const items: StockShortage[] = missing.map((line) => {
      const product = byId.get(line.productId);
      const sellable =
        !!product &&
        product.type === PRODUCT_TYPE.FIXED_PRICE &&
        product.status === PRODUCT_STATUS.ACTIVE &&
        product.deletedAt === null;
      return {
        productId: line.productId,
        requested: line.quantity,
        available: sellable ? product.stock : 0,
        reason: sellable
          ? STOCK_SHORTAGE_REASON.INSUFFICIENT_STOCK
          : STOCK_SHORTAGE_REASON.UNAVAILABLE,
      };
    });
    const unavailable = items.some(
      (item) => item.reason === STOCK_SHORTAGE_REASON.UNAVAILABLE,
    );
    return new ConflictStateException(
      unavailable ? ERROR_CODE.PRODUCT_UNAVAILABLE : ERROR_CODE.OUT_OF_STOCK,
      unavailable
        ? 'Some products are no longer available'
        : 'Not enough stock for some products',
      { items },
    );
  }
}
