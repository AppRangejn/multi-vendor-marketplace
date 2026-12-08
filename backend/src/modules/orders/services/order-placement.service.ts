import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  CURRENCY,
  DOMAIN_EVENT,
  ERROR_CODE,
  MAX_STORED_AMOUNT,
  ORDER_SOURCE,
} from '#common/constants/index.js';
import { BusinessRuleException } from '#common/exceptions/app.exception.js';
import type { Product } from '#generated/prisma/client.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { CommissionService } from '#modules/payments-ledger/services/commission.service.js';
import { PaymentsService } from '#modules/payments-ledger/services/payments.service.js';
import { OrderDto } from '../dto/order-response.dto.js';
import { OrdersRepository } from '../repositories/orders.repository.js';

export interface PlacementLine {
  product: Product;
  quantity: number;
  unitPrice: number;
  isAuctionWin?: boolean;
}

export interface SellerOrderDraft {
  sellerId: string;
  subtotal: number;
  commissionBps: number;
  commissionAmount: number;
  lines: PlacementLine[];
}

export const linesTotal = (lines: readonly PlacementLine[]): number =>
  lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

export function splitBySeller(
  lines: readonly PlacementLine[],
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
    draft.subtotal += line.unitPrice * line.quantity;
    drafts.set(draft.sellerId, draft);
  }
  return [...drafts.values()].map((draft) => ({
    ...draft,
    commissionAmount: commission(draft.subtotal),
  }));
}

@Injectable()
export class OrderPlacementService {
  private readonly logger = new Logger(OrderPlacementService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly commission: CommissionService,
    private readonly payments: PaymentsService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
    private readonly metrics: MetricsService,
  ) {}

  async place(
    tx: PrismaTransactionClient,
    customerId: string,
    lines: readonly PlacementLine[],
  ): Promise<OrderDto> {
    const totalAmount = linesTotal(lines);
    if (totalAmount > MAX_STORED_AMOUNT) {
      throw new BusinessRuleException(
        ERROR_CODE.CART_LIMIT_EXCEEDED,
        'Order total exceeds the maximum allowed amount',
      );
    }
    const drafts = splitBySeller(
      lines,
      (subtotal) => this.commission.calculate(subtotal),
      this.commission.rateBps,
    );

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
              create: draft.lines.map((line) => ({
                productId: line.product.id,
                titleSnapshot: line.product.title,
                unitPrice: line.unitPrice,
                quantity: line.quantity,
                isAuctionWin: line.isAuctionWin ?? false,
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
        source: lines.some((line) => line.isAuctionWin)
          ? ORDER_SOURCE.AUCTION
          : ORDER_SOURCE.CART,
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

  async placed(order: OrderDto, customerId: string): Promise<void> {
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
}
