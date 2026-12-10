import { Injectable, Logger } from '@nestjs/common';
import {
  BID_ACCEPTED,
  DOMAIN_EVENT,
  IDEMPOTENCY,
  METRIC_LABEL,
} from '#common/constants/index.js';
import {
  AppException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { IdempotencyService } from '#infrastructure/idempotency/idempotency.service.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { AuctionDto, BidDto, type BidResultDto } from '../dto/auction.dto.js';
import { AuctionsRepository } from '../repositories/auctions.repository.js';
import { BidsRepository } from '../repositories/bids.repository.js';
import { auctionEvent } from './auction-events.js';
import { assertBidAccepted } from './bid-rules.js';

@Injectable()
export class BiddingService {
  private readonly logger = new Logger(BiddingService.name);

  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly auctions: AuctionsRepository,
    private readonly bids: BidsRepository,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
    private readonly metrics: MetricsService,
  ) {}

  async placeBid(
    bidderId: string,
    productId: string,
    amount: number,
    idempotencyKey: string,
  ): Promise<BidResultDto> {
    try {
      const { value, replayed } = await this.idempotency.run(
        {
          userId: bidderId,
          scope: IDEMPOTENCY.SCOPE.BID,
          key: idempotencyKey,
          payload: { productId, amount },
        },
        (tx) => this.bidInTransaction(tx, bidderId, productId, amount),
      );
      if (!replayed) {
        this.metrics.bids.inc({ [METRIC_LABEL.RESULT]: BID_ACCEPTED });
        this.logger.log(
          { productId, bidderId, amount, bidsCount: value.auction.bidsCount },
          'Bid accepted',
        );
        await this.cache.invalidateProduct(productId);
      }
      return value;
    } catch (error) {
      if (error instanceof AppException) {
        this.metrics.bids.inc({ [METRIC_LABEL.RESULT]: error.code });
      }
      throw error;
    }
  }

  private async bidInTransaction(
    tx: PrismaTransactionClient,
    bidderId: string,
    productId: string,
    amount: number,
  ): Promise<BidResultDto> {
    const locked = await this.auctions.lock(productId, tx);
    if (!locked) throw new EntityNotFoundException('Auction');
    const { auction, now } = locked;
    assertBidAccepted(auction, bidderId, amount, now);

    const bid = await this.bids.create(
      { auctionId: productId, bidderId, amount, round: auction.round },
      tx,
    );
    const updated = await this.auctions.update(
      productId,
      {
        currentPrice: amount,
        leadingBidderId: bidderId,
        bidsCount: { increment: 1 },
      },
      tx,
    );
    await this.outbox.append(
      tx,
      auctionEvent(
        DOMAIN_EVENT.AUCTION_BID_PLACED,
        updated,
        auction.product.sellerId,
        {
          bidId: bid.id,
          amount,
          bidderId,
          previousLeaderId: auction.leadingBidderId,
        },
      ),
    );
    const bidder = await tx.user.findUniqueOrThrow({
      where: { id: bidderId },
      select: { id: true, name: true },
    });
    return {
      bid: BidDto.from({ ...bid, bidder }, bidderId),
      auction: AuctionDto.from(updated, auction.product, bidderId, now),
    };
  }
}
