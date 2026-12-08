import { Injectable } from '@nestjs/common';
import type { Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export const CART_ITEM_DETAILS = {
  product: {
    include: { seller: { select: { userId: true, storeName: true } } },
  },
} satisfies Prisma.CartItemInclude;

export type CartItemWithProduct = Prisma.CartItemGetPayload<{
  include: typeof CART_ITEM_DETAILS;
}>;

@Injectable()
export class CartRepository {
  constructor(private readonly prisma: PrismaService) {}

  findItems(
    userId: string,
    tx: PrismaTransactionClient = this.prisma,
  ): Promise<CartItemWithProduct[]> {
    return tx.cartItem.findMany({
      where: { cart: { userId } },
      include: CART_ITEM_DETAILS,
      orderBy: [{ addedAt: 'asc' }, { id: 'asc' }],
    });
  }

  async lockCart(
    userId: string,
    tx: PrismaTransactionClient,
  ): Promise<{ id: string; sessionStartedAt: Date | null }> {
    await tx.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    const [cart] = await tx.$queryRaw<
      { id: string; sessionStartedAt: Date | null }[]
    >`SELECT id, session_started_at AS "sessionStartedAt" FROM carts WHERE user_id = ${userId}::uuid FOR UPDATE`;
    return cart;
  }

  countItems(cartId: string, tx: PrismaTransactionClient): Promise<number> {
    return tx.cartItem.count({ where: { cartId } });
  }

  hasItem(
    cartId: string,
    productId: string,
    tx: PrismaTransactionClient,
  ): Promise<boolean> {
    return tx.cartItem
      .count({ where: { cartId, productId } })
      .then((count) => count > 0);
  }

  async upsertItem(
    cartId: string,
    productId: string,
    quantity: number,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    await tx.cartItem.upsert({
      where: { cartId_productId: { cartId, productId } },
      create: { cartId, productId, quantity },
      update: { quantity },
    });
  }

  async startSession(cartId: string, tx: PrismaTransactionClient) {
    await tx.cart.update({
      where: { id: cartId },
      data: { sessionStartedAt: new Date() },
    });
  }

  async removeItems(
    userId: string,
    productIds: readonly string[] | undefined,
    tx: PrismaTransactionClient = this.prisma,
  ): Promise<void> {
    await tx.cartItem.deleteMany({
      where: {
        cart: { userId },
        ...(productIds ? { productId: { in: [...productIds] } } : {}),
      },
    });
    await tx.cart.updateMany({
      where: { userId, items: { none: {} } },
      data: { sessionStartedAt: null },
    });
  }

  async removeProductFromAllCarts(productId: string): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const carts = await tx.cartItem.findMany({
        where: { productId },
        select: { cartId: true },
      });
      const { count } = await tx.cartItem.deleteMany({ where: { productId } });
      if (carts.length > 0) {
        await tx.cart.updateMany({
          where: {
            id: { in: carts.map((c) => c.cartId) },
            items: { none: {} },
          },
          data: { sessionStartedAt: null },
        });
      }
      return count;
    });
  }
}
