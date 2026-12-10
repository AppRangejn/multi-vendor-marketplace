import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsISO8601, IsOptional, Max, Min } from 'class-validator';
import {
  AUCTION_RULES,
  AUCTION_STATUS,
  type AuctionStatus,
  MAX_STORED_AMOUNT,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import type { Auction, Product } from '#generated/prisma/client.js';
import type { BidWithBidder } from '../repositories/bids.repository.js';
import { isAuctionMine } from '../services/auction-owner.js';
import { minNextBid } from '../services/bid-rules.js';

export class PlaceBidDto {
  @ApiProperty({
    minimum: 1,
    maximum: MAX_STORED_AMOUNT,
    description: 'Minor units',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_STORED_AMOUNT)
  amount: number;
}

export class RelistAuctionDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601()
  endsAt: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_STORED_AMOUNT })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_STORED_AMOUNT)
  startPrice?: number;

  @ApiPropertyOptional({ minimum: AUCTION_RULES.MIN_BID_STEP })
  @IsOptional()
  @IsInt()
  @Min(AUCTION_RULES.MIN_BID_STEP)
  @Max(MAX_STORED_AMOUNT)
  bidStep?: number;
}

export class SellerAuctionQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(AUCTION_STATUS) })
  @IsOptional()
  @IsIn(Object.values(AUCTION_STATUS))
  status?: AuctionStatus;
}

export class AuctionDto {
  @ApiProperty({ format: 'uuid' }) productId: string;
  @ApiProperty() title: string;
  @ApiProperty({ format: 'uuid' }) sellerId: string;
  @ApiProperty({ enum: Object.values(AUCTION_STATUS) }) status: AuctionStatus;
  @ApiProperty() round: number;
  @ApiProperty() startPrice: number;
  @ApiProperty() bidStep: number;
  @ApiProperty() currentPrice: number;
  @ApiProperty() minNextBid: number;
  @ApiProperty() bidsCount: number;
  @ApiProperty({
    description:
      'The viewer leads an active auction or won a finished one; false for anonymous viewers',
  })
  isMine: boolean;
  @ApiProperty({ nullable: true, type: Date }) checkoutDeadline: Date | null;
  @ApiProperty() startsAt: Date;
  @ApiProperty() endsAt: Date;
  @ApiProperty({
    description: 'Lets clients render countdowns without clock drift',
  })
  serverTime: Date;
  @ApiProperty() version: number;

  static from(
    auction: Auction,
    product: Pick<Product, 'title' | 'sellerId'>,
    viewerId?: string,
    now = new Date(),
  ): AuctionDto {
    return {
      productId: auction.productId,
      title: product.title,
      sellerId: product.sellerId,
      status: auction.status,
      round: auction.round,
      startPrice: auction.startPrice,
      bidStep: auction.bidStep,
      currentPrice: auction.currentPrice,
      minNextBid: minNextBid(auction),
      bidsCount: auction.bidsCount,
      isMine: isAuctionMine(auction, viewerId),
      checkoutDeadline: auction.checkoutDeadline,
      startsAt: auction.startsAt,
      endsAt: auction.endsAt,
      serverTime: now,
      version: auction.version,
    };
  }
}

export class BidderDto {
  @ApiProperty({ example: 'J***' }) displayName: string;
  @ApiProperty({ description: 'The bid was placed by the viewer' })
  isMine: boolean;
}

export class BidDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() amount: number;
  @ApiProperty() round: number;
  @ApiProperty({ type: BidderDto }) bidder: BidderDto;
  @ApiProperty() createdAt: Date;

  static from(bid: BidWithBidder, viewerId?: string): BidDto {
    return {
      id: bid.id,
      amount: bid.amount,
      round: bid.round,
      bidder: {
        displayName: `${bid.bidder.name.charAt(0).toUpperCase()}***`,
        isMine: viewerId !== undefined && bid.bidder.id === viewerId,
      },
      createdAt: bid.createdAt,
    };
  }
}

export class BidResultDto {
  @ApiProperty({ type: BidDto }) bid: BidDto;
  @ApiProperty({ type: AuctionDto }) auction: AuctionDto;
}

export class SellerAuctionListDto {
  @ApiProperty({ type: [AuctionDto] }) items: AuctionDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
