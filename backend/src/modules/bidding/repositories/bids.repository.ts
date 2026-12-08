import { Injectable } from '@nestjs/common';
import type { Bid, Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export const BID_DETAILS = {
  bidder: { select: { id: true, name: true } },
} satisfies Prisma.BidInclude;

export type BidWithBidder = Prisma.BidGetPayload<{
  include: typeof BID_DETAILS;
}>;

@Injectable()
export class BidsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.BidUncheckedCreateInput,
    tx: PrismaTransactionClient,
  ): Promise<Bid> {
    return tx.bid.create({ data });
  }

  listRound(
    auctionId: string,
    round: number,
    limit: number,
  ): Promise<BidWithBidder[]> {
    return this.prisma.bid.findMany({
      where: { auctionId, round },
      include: BID_DETAILS,
      orderBy: [{ amount: 'desc' }, { createdAt: 'asc' }],
      take: limit,
    });
  }
}
