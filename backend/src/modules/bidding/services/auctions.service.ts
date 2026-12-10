import { Injectable } from '@nestjs/common';
import {
  AUCTION_RELISTABLE_STATUSES,
  AUCTION_RULES,
  AUCTION_STATUS,
  AUCTION_LOT_STOCK,
  CHECKOUT_LIMITS,
  DOMAIN_EVENT,
  ERROR_CODE,
  IDEMPOTENCY,
  PRODUCT_STATUS,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import {
  ConflictStateException,
  EntityNotFoundException,
  ForbiddenActionException,
} from '#common/exceptions/app.exception.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { OrderDto } from '#modules/orders/dto/order-response.dto.js';
import { OrderPlacementService } from '#modules/orders/services/order-placement.service.js';
import { assertAuctionSchedule } from '#modules/products/services/product-rules.js';
import {
  AuctionDto,
  BidDto,
  type RelistAuctionDto,
  type SellerAuctionListDto,
  type SellerAuctionQueryDto,
} from '../dto/auction.dto.js';
import {
  type AuctionWithProduct,
  AuctionsRepository,
} from '../repositories/auctions.repository.js';
import { BidsRepository } from '../repositories/bids.repository.js';
import { auctionEvent } from './auction-events.js';

const isLive = (auction: AuctionWithProduct) =>
  auction.product.deletedAt === null &&
  auction.product.status === PRODUCT_STATUS.ACTIVE;

@Injectable()
export class AuctionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
    private readonly auctions: AuctionsRepository,
    private readonly bids: BidsRepository,
    private readonly placement: OrderPlacementService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
  ) {}

  async view(productId: string, viewerId?: string): Promise<AuctionDto> {
    const auction = await this.requireVisible(productId);
    return AuctionDto.from(auction, auction.product, viewerId);
  }

  async recentBids(productId: string, viewerId?: string): Promise<BidDto[]> {
    const auction = await this.requireVisible(productId);
    const bids = await this.bids.listRound(
      productId,
      auction.round,
      AUCTION_RULES.RECENT_BIDS_LIMIT,
    );
    return bids.map((bid) => BidDto.from(bid, viewerId));
  }

  async checkout(
    customerId: string,
    productId: string,
    idempotencyKey: string,
  ): Promise<OrderDto> {
    const { value, replayed } = await this.idempotency.run(
      {
        userId: customerId,
        scope: IDEMPOTENCY.SCOPE.CHECKOUT,
        key: idempotencyKey,
        payload: { auctionProductId: productId },
      },
      (tx) => this.checkoutInTransaction(tx, customerId, productId),
      { timeoutMs: CHECKOUT_LIMITS.TRANSACTION_TIMEOUT_MS },
    );
    if (!replayed) await this.placement.placed(value, customerId);
    return value;
  }

  async listForSeller(
    sellerId: string,
    query: SellerAuctionQueryDto,
  ): Promise<SellerAuctionListDto> {
    const { items, total } = await this.auctions.listForSeller(
      sellerId,
      query.status,
      query,
    );
    return paginate(
      items.map((auction) =>
        AuctionDto.from(auction, auction.product, sellerId),
      ),
      total,
      query,
    );
  }

  async relist(
    sellerId: string,
    productId: string,
    dto: RelistAuctionDto,
  ): Promise<AuctionDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const locked = await this.auctions.lock(productId, tx);
      if (!locked || locked.auction.product.sellerId !== sellerId) {
        throw new EntityNotFoundException('Auction');
      }
      const { auction, now } = locked;
      const relistable =
        AUCTION_RELISTABLE_STATUSES.includes(auction.status) ||
        (auction.status === AUCTION_STATUS.SOLD &&
          !(await this.auctions.hasOpenWinOrder(productId, tx)));
      if (!relistable) {
        throw new ConflictStateException(
          ERROR_CODE.INVALID_STATUS_TRANSITION,
          `A ${auction.status} auction cannot be relisted`,
        );
      }
      if (!isLive(auction)) {
        throw new ConflictStateException(
          ERROR_CODE.PRODUCT_UNAVAILABLE,
          'Only published products can be relisted',
        );
      }
      const schedule = { startsAt: now, endsAt: new Date(dto.endsAt) };
      assertAuctionSchedule(schedule, now);

      const startPrice = dto.startPrice ?? auction.startPrice;
      const updated = await this.auctions.update(
        productId,
        {
          status: AUCTION_STATUS.ACTIVE,
          round: { increment: 1 },
          startPrice,
          bidStep: dto.bidStep ?? auction.bidStep,
          currentPrice: startPrice,
          bidsCount: 0,
          leadingBidderId: null,
          winnerId: null,
          checkoutDeadline: null,
          ...schedule,
        },
        tx,
      );
      await this.restoreLot(tx, productId);
      await this.outbox.append(
        tx,
        auctionEvent(DOMAIN_EVENT.AUCTION_RELISTED, updated, sellerId),
      );
      return AuctionDto.from(updated, auction.product, sellerId, now);
    });
    await this.cache.invalidateProduct(productId);
    return result;
  }

  private async checkoutInTransaction(
    tx: PrismaTransactionClient,
    customerId: string,
    productId: string,
  ): Promise<OrderDto> {
    const locked = await this.auctions.lock(productId, tx);
    if (!locked) throw new EntityNotFoundException('Auction');
    const { auction, now } = locked;
    if (
      auction.status !== AUCTION_STATUS.AWAITING_CHECKOUT ||
      auction.winnerId !== customerId
    ) {
      throw new ForbiddenActionException(
        'Only the winner can check out this auction',
        ERROR_CODE.AUCTION_NOT_WON_BY_USER,
      );
    }
    if (!auction.checkoutDeadline || auction.checkoutDeadline <= now) {
      throw new ConflictStateException(
        ERROR_CODE.AUCTION_ENDED,
        'The checkout window for this auction has closed',
        { checkoutDeadline: auction.checkoutDeadline },
      );
    }
    if (auction.product.deletedAt !== null) {
      throw new ConflictStateException(
        ERROR_CODE.PRODUCT_UNAVAILABLE,
        'This lot is no longer available',
      );
    }
    if (await this.auctions.hasOpenWinOrder(productId, tx)) {
      throw new ConflictStateException(
        ERROR_CODE.CONFLICT,
        'This auction has already been checked out',
      );
    }
    return this.placement.place(tx, customerId, [
      {
        product: auction.product,
        quantity: 1,
        unitPrice: auction.currentPrice,
        isAuctionWin: true,
      },
    ]);
  }

  private async restoreLot(tx: PrismaTransactionClient, productId: string) {
    await tx.product.updateMany({
      where: { id: productId, stock: { lt: AUCTION_LOT_STOCK } },
      data: { stock: AUCTION_LOT_STOCK, version: { increment: 1 } },
    });
  }

  private async requireVisible(productId: string): Promise<AuctionWithProduct> {
    const auction = await this.auctions.findDetails(productId);
    if (!auction || !isLive(auction))
      throw new EntityNotFoundException('Auction');
    return auction;
  }
}
