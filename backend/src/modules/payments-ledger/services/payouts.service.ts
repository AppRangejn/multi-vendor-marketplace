import { Injectable, Logger } from '@nestjs/common';
import {
  CURRENCY,
  PAYMENT_RULES,
  PAYOUT_STATUS,
} from '#common/constants/index.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { LedgerRepository } from '../repositories/ledger.repository.js';
import { PayoutsRepository } from '../repositories/payouts.repository.js';
import { LedgerService } from './ledger.service.js';

@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerEntries: LedgerRepository,
    private readonly payouts: PayoutsRepository,
    private readonly ledger: LedgerService,
  ) {}

  async settle(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - PAYMENT_RULES.PAYOUT_HOLD_MS);
    let created = 0;
    for (const sellerId of await this.ledgerEntries.sellersWithEligible(
      cutoff,
    )) {
      try {
        if (await this.settleSeller(sellerId, cutoff, now)) created++;
      } catch (error) {
        this.logger.error(
          { err: error, sellerId },
          'Could not settle the seller payout',
        );
      }
    }
    return created;
  }

  private settleSeller(
    sellerId: string,
    cutoff: Date,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await this.payouts.lockSeller(sellerId, tx);
      const entries = await this.ledgerEntries.findEligible(
        sellerId,
        cutoff,
        tx,
      );
      const amount = entries.reduce((sum, entry) => sum + entry.amount, 0n);
      if (amount <= 0n) return false;

      const payout = await this.payouts.create(
        {
          sellerId,
          amount,
          currency: CURRENCY,
          status: PAYOUT_STATUS.PAID,
          paidAt: now,
        },
        tx,
      );
      await this.ledgerEntries.attachToPayout(
        entries.map((entry) => entry.id),
        payout.id,
        tx,
      );
      await this.ledger.recordPayout(tx, sellerId, payout.id, amount);
      this.logger.log(
        { sellerId, payoutId: payout.id, amount: Number(amount) },
        'Payout paid',
      );
      return true;
    });
  }
}
