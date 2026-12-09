import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  CHECKOUT_LIMITS,
  DOMAIN_EVENT,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
} from '#common/constants/index.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { CartRepository } from '../repositories/cart.repository.js';

export interface RestoreLine {
  productId: string;
  quantity: number;
}

export interface FailedOrder {
  orderId: string;
  customerId: string;
  items: readonly RestoreLine[];
}

const mergeLines = (lines: readonly RestoreLine[]): RestoreLine[] => {
  const merged = new Map<string, number>();
  for (const line of lines) {
    merged.set(
      line.productId,
      (merged.get(line.productId) ?? 0) + line.quantity,
    );
  }
  return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
};

@Injectable()
export class CartRestoreService {
  private readonly logger = new Logger(CartRestoreService.name);

  constructor(
    private readonly carts: CartRepository,
    private readonly outbox: OutboxWriter,
  ) {}

  async restore(
    tx: PrismaTransactionClient,
    order: FailedOrder,
  ): Promise<string[]> {
    const lines = mergeLines(order.items);
    if (lines.length === 0) return [];

    const cart = await this.carts.lockCart(order.customerId, tx);
    const purchasable = new Set(
      (
        await tx.product.findMany({
          where: {
            id: { in: lines.map((line) => line.productId) },
            type: PRODUCT_TYPE.FIXED_PRICE,
            status: PRODUCT_STATUS.ACTIVE,
            deletedAt: null,
            sellerId: { not: order.customerId },
          },
          select: { id: true },
        })
      ).map((product) => product.id),
    );
    const existing = new Map(
      (
        await tx.cartItem.findMany({
          where: { cartId: cart.id },
          select: { productId: true, quantity: true },
        })
      ).map((item) => [item.productId, item.quantity]),
    );

    let lineCount = existing.size;
    const restored: string[] = [];
    for (const line of lines) {
      if (!purchasable.has(line.productId)) continue;
      const current = existing.get(line.productId);
      if (
        current === undefined &&
        lineCount >= CHECKOUT_LIMITS.MAX_CART_ITEMS
      ) {
        continue;
      }
      const quantity = Math.min(
        Math.max(current ?? 0, line.quantity),
        CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM,
      );
      if (quantity !== current) {
        await this.carts.upsertItem(cart.id, line.productId, quantity, tx);
      }
      if (current === undefined) lineCount++;
      restored.push(line.productId);
    }
    if (restored.length === 0) return [];

    if (!cart.sessionStartedAt) await this.carts.startSession(cart.id, tx);
    await this.outbox.append(tx, {
      type: DOMAIN_EVENT.CART_RESTORED,
      aggregateType: AGGREGATE.CART,
      aggregateId: cart.id,
      payload: {
        cartId: cart.id,
        userId: order.customerId,
        orderId: order.orderId,
        productIds: restored,
      },
    });
    this.logger.log(
      { orderId: order.orderId, restored: restored.length },
      'Cart restored after a failed payment',
    );
    return restored;
  }
}
