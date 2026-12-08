import { Injectable } from '@nestjs/common';
import {
  CHECKOUT_LIMITS,
  ERROR_CODE,
  IDEMPOTENCY,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
} from '#common/exceptions/app.exception.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import {
  type CartItemWithProduct,
  CartRepository,
} from '#modules/cart/repositories/cart.repository.js';
import { StockService } from '#modules/products/services/stock.service.js';
import type { CheckoutDto } from '../dto/order-input.dto.js';
import type { OrderDto } from '../dto/order-response.dto.js';
import {
  linesTotal,
  OrderPlacementService,
} from './order-placement.service.js';

@Injectable()
export class CheckoutService {
  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly carts: CartRepository,
    private readonly stock: StockService,
    private readonly placement: OrderPlacementService,
  ) {}

  async checkout(
    customerId: string,
    idempotencyKey: string,
    dto: CheckoutDto,
  ): Promise<OrderDto> {
    const { value: order, replayed } = await this.idempotency.run(
      {
        userId: customerId,
        scope: IDEMPOTENCY.SCOPE.CHECKOUT,
        key: idempotencyKey,
        payload: dto,
      },
      (tx) => this.place(customerId, dto, tx),
      { timeoutMs: CHECKOUT_LIMITS.TRANSACTION_TIMEOUT_MS },
    );
    if (!replayed) await this.placement.placed(order, customerId);
    return order;
  }

  private async place(
    customerId: string,
    dto: CheckoutDto,
    tx: PrismaTransactionClient,
  ): Promise<OrderDto> {
    await this.carts.lockCart(customerId, tx);
    const items = await this.carts.findItems(customerId, tx);
    if (items.length === 0) {
      throw new BusinessRuleException(ERROR_CODE.CART_EMPTY, 'Cart is empty');
    }
    this.assertNotOwnProducts(customerId, items);

    const reserved = await this.stock.reserve(
      tx,
      items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
    );
    const lines = items.map((item) => {
      const product = reserved.get(item.productId)!;
      return { product, quantity: item.quantity, unitPrice: product.price! };
    });

    const totalAmount = linesTotal(lines);
    if (dto.expectedTotal !== undefined && dto.expectedTotal !== totalAmount) {
      throw new ConflictStateException(
        ERROR_CODE.PRICE_CHANGED,
        'Prices changed since the cart was reviewed',
        { expectedTotal: dto.expectedTotal, actualTotal: totalAmount },
      );
    }

    const order = await this.placement.place(tx, customerId, lines);
    await this.carts.removeItems(customerId, undefined, tx);
    return order;
  }

  private assertNotOwnProducts(
    customerId: string,
    items: readonly CartItemWithProduct[],
  ): void {
    const own = items.filter((item) => item.product.sellerId === customerId);
    if (own.length > 0) {
      throw new BusinessRuleException(
        ERROR_CODE.CANNOT_BUY_OWN_PRODUCT,
        'You cannot buy your own products',
        { productIds: own.map((item) => item.productId) },
      );
    }
  }
}
