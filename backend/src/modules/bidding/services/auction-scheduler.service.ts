import { Injectable, Logger } from '@nestjs/common';
import {
  AUCTION_LOT_STOCK,
  AUCTION_RETURNABLE_STATUSES,
  AUCTION_RULES,
  AUCTION_STATUS,
  AUCTION_UNSOLD_REASON,
  DOMAIN_EVENT,
  PRODUCT_STATUS,
} from '#common/constants/index.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { ProductEvents } from '#modules/products/services/product-events.js';
import {
  type AuctionWithProduct,
  AuctionsRepository,
} from '../repositories/auctions.repository.js';
import { auctionEvent } from './auction-events.js';

@Injectable()
export class AuctionSchedulerService {
  private readonly logger = new Logger(AuctionSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auctions: AuctionsRepository,
    private readonly outbox: OutboxWriter,
    private readonly productEvents: ProductEvents,
    private readonly cache: CacheService,
  ) {}

  async closeDue(at?: Date): Promise<string[]> {
    const closed = await this.prisma.$transaction(async (tx) => {
      const now = at ?? (await this.auctions.databaseNow(tx));
      const due = await this.auctions.lockDue(
        AUCTION_STATUS.ACTIVE,
        'ends_at',
        now,
        AUCTION_RULES.SWEEP_BATCH_SIZE,
        tx,
      );
      for (const auction of due) await this.close(tx, auction, now);
      return due.map((auction) => auction.productId);
    });
    await this.cache.invalidateProducts(closed);
    if (closed.length > 0) this.logger.log({ closed }, 'Auctions closed');
    return closed;
  }

  async expireCheckouts(at?: Date): Promise<string[]> {
    const expired = await this.prisma.$transaction(async (tx) => {
      const now = at ?? (await this.auctions.databaseNow(tx));
      const due = await this.auctions.lockDue(
        AUCTION_STATUS.AWAITING_CHECKOUT,
        'checkout_deadline',
        now,
        AUCTION_RULES.SWEEP_BATCH_SIZE,
        tx,
      );
      const ids: string[] = [];
      for (const auction of due) {
        if (await this.auctions.hasOpenWinOrder(auction.productId, tx)) {
          continue;
        }
        await this.expire(tx, auction, now);
        ids.push(auction.productId);
      }
      return ids;
    });
    await this.cache.invalidateProducts(expired);
    if (expired.length > 0) {
      this.logger.warn({ expired }, 'Auction checkout windows expired');
    }
    return expired;
  }

  async markSold(tx: PrismaTransactionClient, productId: string) {
    const locked = await this.auctions.lock(productId, tx);
    if (locked?.auction.status !== AUCTION_STATUS.AWAITING_CHECKOUT) return;
    if (!(await this.auctions.hasOpenWinOrder(productId, tx))) {
      this.logger.warn(
        { productId },
        'Winning order was closed before the sale was booked, lot stays unsold',
      );
      return;
    }
    await this.auctions.update(productId, { status: AUCTION_STATUS.SOLD }, tx);
    const [product] = await tx.product.updateManyAndReturn({
      where: { id: productId, stock: { gt: 0 } },
      data: { stock: 0, version: { increment: 1 } },
    });
    if (product) {
      await this.productEvents.stockChanged(tx, [
        { product, previousStock: AUCTION_LOT_STOCK },
      ]);
    }
    this.logger.log({ productId }, 'Auction lot sold');
  }

  async returnLot(tx: PrismaTransactionClient, productId: string) {
    const locked = await this.auctions.lock(productId, tx);
    if (
      !locked ||
      !AUCTION_RETURNABLE_STATUSES.includes(locked.auction.status)
    ) {
      return;
    }
    if (await this.auctions.hasOpenWinOrder(productId, tx)) return;

    const { auction } = locked;
    const updated = await this.auctions.update(
      productId,
      {
        status: AUCTION_STATUS.UNSOLD,
        winnerId: null,
        checkoutDeadline: null,
      },
      tx,
    );
    const [product] = await tx.product.updateManyAndReturn({
      where: { id: productId, stock: { lt: AUCTION_LOT_STOCK } },
      data: { stock: AUCTION_LOT_STOCK, version: { increment: 1 } },
    });
    if (product) {
      await this.productEvents.stockChanged(tx, [
        { product, previousStock: auction.product.stock },
      ]);
    }
    await this.outbox.append(
      tx,
      auctionEvent(
        DOMAIN_EVENT.AUCTION_UNSOLD,
        updated,
        auction.product.sellerId,
        {
          reason: AUCTION_UNSOLD_REASON.SALE_CANCELLED,
          previousWinnerId: auction.winnerId,
        },
      ),
    );
    this.logger.log(
      { productId },
      'Auction lot returned after the sale was cancelled',
    );
  }

  private async close(
    tx: PrismaTransactionClient,
    auction: AuctionWithProduct,
    now: Date,
  ): Promise<void> {
    const sellerId = auction.product.sellerId;
    if (!auction.leadingBidderId) {
      const updated = await this.auctions.update(
        auction.productId,
        { status: AUCTION_STATUS.UNSOLD },
        tx,
      );
      await this.outbox.append(
        tx,
        auctionEvent(DOMAIN_EVENT.AUCTION_UNSOLD, updated, sellerId, {
          reason: AUCTION_UNSOLD_REASON.NO_BIDS,
        }),
      );
      return;
    }
    const checkoutDeadline = new Date(
      now.getTime() + AUCTION_RULES.WINNER_CHECKOUT_WINDOW_MS,
    );
    const updated = await this.auctions.update(
      auction.productId,
      {
        status: AUCTION_STATUS.AWAITING_CHECKOUT,
        winnerId: auction.leadingBidderId,
        checkoutDeadline,
      },
      tx,
    );
    await this.outbox.append(
      tx,
      auctionEvent(DOMAIN_EVENT.AUCTION_WON, updated, sellerId, {
        winnerId: auction.leadingBidderId,
        amount: auction.currentPrice,
        checkoutDeadline: checkoutDeadline.toISOString(),
      }),
    );
  }

  private async expire(
    tx: PrismaTransactionClient,
    auction: AuctionWithProduct,
    now: Date,
  ): Promise<void> {
    const live =
      auction.product.deletedAt === null &&
      auction.product.status === PRODUCT_STATUS.ACTIVE;
    const duration = Math.max(
      auction.endsAt.getTime() - auction.startsAt.getTime(),
      AUCTION_RULES.MIN_DURATION_MS,
    );
    const updated = await this.auctions.update(
      auction.productId,
      live
        ? {
            status: AUCTION_STATUS.ACTIVE,
            round: { increment: 1 },
            currentPrice: auction.startPrice,
            bidsCount: 0,
            leadingBidderId: null,
            winnerId: null,
            checkoutDeadline: null,
            startsAt: now,
            endsAt: new Date(now.getTime() + duration),
          }
        : { status: AUCTION_STATUS.CHECKOUT_EXPIRED },
      tx,
    );
    await this.outbox.append(
      tx,
      auctionEvent(
        DOMAIN_EVENT.AUCTION_CHECKOUT_EXPIRED,
        updated,
        auction.product.sellerId,
        { previousWinnerId: auction.winnerId, relisted: live },
      ),
    );
  }
}
