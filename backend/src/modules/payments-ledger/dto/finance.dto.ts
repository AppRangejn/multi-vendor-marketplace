import { ApiProperty } from '@nestjs/swagger';
import {
  LEDGER_ENTRY_TYPE,
  type LedgerEntryType,
  PAYOUT_STATUS,
  type PayoutStatus,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import type { LedgerEntry, Payout } from '#generated/prisma/client.js';

export class SellerBalanceDto {
  @ApiProperty() currency: string;
  @ApiProperty({ description: 'Sum of SALE entries' }) grossSales: number;
  @ApiProperty({ description: 'Commission charged minus reversals' })
  commission: number;
  @ApiProperty() refunds: number;
  @ApiProperty() paidOut: number;
  @ApiProperty({ description: 'Earned but not yet paid out' })
  balance: number;
  @ApiProperty({ description: 'Part of the balance past the hold period' })
  availableForPayout: number;
  @ApiProperty() onHold: number;
}

export class LedgerEntryDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: Object.values(LEDGER_ENTRY_TYPE) })
  type: LedgerEntryType;
  @ApiProperty({ description: 'Signed amount from the seller perspective' })
  amount: number;
  @ApiProperty() currency: string;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  sellerOrderId: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  sellerOrderItemId: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  payoutId: string | null;
  @ApiProperty() createdAt: Date;

  static from(entry: LedgerEntry): LedgerEntryDto {
    return {
      id: entry.id,
      type: entry.type,
      amount: Number(entry.amount),
      currency: entry.currency,
      sellerOrderId: entry.sellerOrderId,
      sellerOrderItemId: entry.sellerOrderItemId,
      payoutId: entry.payoutId,
      createdAt: entry.createdAt,
    };
  }
}

export class PayoutDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty({ enum: Object.values(PAYOUT_STATUS) }) status: PayoutStatus;
  @ApiProperty({ nullable: true, type: Date }) paidAt: Date | null;
  @ApiProperty() createdAt: Date;

  static from(payout: Payout): PayoutDto {
    return {
      id: payout.id,
      amount: Number(payout.amount),
      currency: payout.currency,
      status: payout.status,
      paidAt: payout.paidAt,
      createdAt: payout.createdAt,
    };
  }
}

export class LedgerEntryListDto {
  @ApiProperty({ type: [LedgerEntryDto] }) items: LedgerEntryDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}

export class PayoutListDto {
  @ApiProperty({ type: [PayoutDto] }) items: PayoutDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
