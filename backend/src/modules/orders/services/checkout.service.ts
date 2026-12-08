import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  CHECKOUT_LIMITS,
  CURRENCY,
  DOMAIN_EVENT,
  ERROR_CODE,
  IDEMPOTENCY,
  MAX_STORED_AMOUNT,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
} from '#common/exceptions/app.exception.js';
import type { Product } from '#generated/prisma/client.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import {
  type CartItemWithProduct,
  CartRepository,
} from '#modules/cart/repositories/cart.repository.js';
import { CommissionService } from '#modules/payments-ledger/services/commission.service.js';
import { PaymentsService } from '#modules/payments-ledger/services/payments.service.js';
import { StockService } from '#modules/products/services/stock.service.js';
import type { CheckoutDto } from '../dto/order-input.dto.js';
import { OrderDto } from '../dto/order-response.dto.js';
import { OrdersRepository } from '../repositories/orders.repository.js';

export interface CheckoutLine {
  product: Product;
  quantity: number;
}

export interface SellerOrderDraft {
  sellerId: string;
  subtotal: number;
  commissionBps: number;
  commissionAmount: number;
  lines: CheckoutLine[];
}

export function splitBySeller(
  lines: readonly CheckoutLine[],
  commission: (subtotal: number) => number,
  commissionBps: number,
): SellerOrderDraft[] {
  const drafts = new Map<string, SellerOrderDraft>();
  for (const line of lines) {
    const draft = drafts.get(line.product.sellerId) ?? {
      sellerId: line.product.sellerId,
      subtotal: 0,
      commissionBps,
      commissionAmount: 0,
      lines: [],
    };
    draft.lines.push(line);
    draft.subtotal += line.product.price! * line.quantity;
    drafts.set(draft.sellerId, draft);
  }
  return [...drafts.values()].map((draft) => ({
    ...draft,
    commissionAmount: commission(draft.subtotal),
  }));
}

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly carts: CartRepository,
    private readonly stock: StockService,
    private readonly orders: OrdersRepository,
    private readonly commission: CommissionService,
    private readonly payments: PaymentsService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
    private readonly metrics: MetricsService,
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

    if (!replayed) {
      this.metrics.ordersPlaced.inc();
      this.logger.log(
        {
          orderId: order.id,
          customerId,
          totalAmount: order.totalAmount,
          sellerOrders: order.sellerOrders.length,
        },
        'Order placed',
      );
      await this.cache.invalidateProducts(
        order.sellerOrders.flatMap((so) => so.items.map((i) => i.productId)),
      );
    }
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
    const lines = items.map((item) => ({
      product: reserved.get(item.productId)!,
      quantity: item.quantity,
    }));

    const drafts = splitBySeller(
      lines,
      (subtotal) => this.commission.calculate(subtotal),
      this.commission.rateBps,
    );
    const totalAmount = drafts.reduce((sum, d) => sum + d.subtotal, 0);
    this.assertTotal(totalAmount, dto.expectedTotal);

    const order = await this.orders.create(
      {
        customerId,
        totalAmount,
        currency: CURRENCY,
        sellerOrders: {
          create: drafts.map((draft) => ({
            sellerId: draft.sellerId,
            subtotal: draft.subtotal,
            commissionBps: draft.commissionBps,
            commissionAmount: draft.commissionAmount,
            items: {
              create: draft.lines.map(({ product, quantity }) => ({
                productId: product.id,
                titleSnapshot: product.title,
                unitPrice: product.price!,
                quantity,
              })),
            },
          })),
        },
      },
      tx,
    );

    await this.payments.createPending(tx, {
      orderId: order.id,
      amount: totalAmount,
      currency: order.currency,
    });
    await this.carts.removeItems(customerId, undefined, tx);
    await this.outbox.append(tx, {
      type: DOMAIN_EVENT.ORDER_PLACED,
      aggregateType: AGGREGATE.ORDER,
      aggregateId: order.id,
      aggregateVersion: order.version,
      payload: {
        orderId: order.id,
        customerId,
        totalAmount,
        currency: order.currency,
        sellerOrders: order.sellerOrders.map((so) => ({
          sellerOrderId: so.id,
          sellerId: so.sellerId,
          subtotal: so.subtotal,
          commissionAmount: so.commissionAmount,
        })),
      },
    });
    return OrderDto.from(order);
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

  private assertTotal(totalAmount: number, expectedTotal?: number): void {
    if (totalAmount > MAX_STORED_AMOUNT) {
      throw new BusinessRuleException(
        ERROR_CODE.CART_LIMIT_EXCEEDED,
        'Order total exceeds the maximum allowed amount',
      );
    }
    if (expectedTotal !== undefined && expectedTotal !== totalAmount) {
      throw new ConflictStateException(
        ERROR_CODE.PRICE_CHANGED,
        'Prices changed since the cart was reviewed',
        { expectedTotal, actualTotal: totalAmount },
      );
    }
  }
}
