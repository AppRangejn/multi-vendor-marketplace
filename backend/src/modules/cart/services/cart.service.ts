import { Injectable } from '@nestjs/common';
import {
  AGGREGATE,
  CHECKOUT_LIMITS,
  DOMAIN_EVENT,
  ERROR_CODE,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { CartDto } from '../dto/cart.dto.js';
import { CartRepository } from '../repositories/cart.repository.js';
import { buildCartView } from './cart-view.js';

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly carts: CartRepository,
    private readonly outbox: OutboxWriter,
  ) {}

  async view(userId: string): Promise<CartDto> {
    return buildCartView(await this.carts.findItems(userId), userId);
  }

  async setItem(
    userId: string,
    productId: string,
    quantity: number,
  ): Promise<CartDto> {
    await this.prisma.$transaction(async (tx) => {
      await this.assertPurchasable(userId, productId, quantity, tx);
      const cart = await this.carts.lockCart(userId, tx);

      if (!(await this.carts.hasItem(cart.id, productId, tx))) {
        const count = await this.carts.countItems(cart.id, tx);
        if (count >= CHECKOUT_LIMITS.MAX_CART_ITEMS) {
          throw new BusinessRuleException(
            ERROR_CODE.CART_LIMIT_EXCEEDED,
            `A cart can hold at most ${CHECKOUT_LIMITS.MAX_CART_ITEMS} different products`,
          );
        }
      }
      await this.carts.upsertItem(cart.id, productId, quantity, tx);

      if (!cart.sessionStartedAt) {
        await this.carts.startSession(cart.id, tx);
        await this.outbox.append(tx, {
          type: DOMAIN_EVENT.CART_CREATED,
          aggregateType: AGGREGATE.CART,
          aggregateId: cart.id,
          payload: { cartId: cart.id, userId },
        });
      }
    });
    return this.view(userId);
  }

  async removeItem(userId: string, productId: string): Promise<CartDto> {
    await this.prisma.$transaction((tx) =>
      this.carts.removeItems(userId, [productId], tx),
    );
    return this.view(userId);
  }

  async clear(userId: string): Promise<void> {
    await this.prisma.$transaction((tx) =>
      this.carts.removeItems(userId, undefined, tx),
    );
  }

  private async assertPurchasable(
    userId: string,
    productId: string,
    quantity: number,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    const product = await tx.product.findFirst({
      where: { id: productId, status: PRODUCT_STATUS.ACTIVE, deletedAt: null },
    });
    if (!product) throw new EntityNotFoundException('Product');
    if (product.type !== PRODUCT_TYPE.FIXED_PRICE) {
      throw new BusinessRuleException(
        ERROR_CODE.PRODUCT_TYPE_MISMATCH,
        'Auction lots are bought by winning the auction, not through the cart',
      );
    }
    if (product.sellerId === userId) {
      throw new BusinessRuleException(
        ERROR_CODE.CANNOT_BUY_OWN_PRODUCT,
        'You cannot buy your own product',
      );
    }
    if (quantity > product.stock) {
      throw new ConflictStateException(
        ERROR_CODE.OUT_OF_STOCK,
        'Not enough stock',
        { productId, requested: quantity, available: product.stock },
      );
    }
  }
}
