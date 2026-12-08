import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  LedgerEntryDto,
  LedgerEntryListDto,
  PayoutDto,
  PayoutListDto,
  SellerBalanceDto,
} from '../dto/finance.dto.js';
import { LedgerRepository } from '../repositories/ledger.repository.js';
import { PayoutsRepository } from '../repositories/payouts.repository.js';
import { LedgerService } from '../services/ledger.service.js';

@ApiTags('seller / finance')
@ApiBearerAuth()
@Roles(ROLE.SELLER)
@Controller('seller/finance')
export class SellerFinanceController {
  constructor(
    private readonly ledger: LedgerService,
    private readonly entries: LedgerRepository,
    private readonly payouts: PayoutsRepository,
  ) {}

  @Get('balance')
  @ApiOkResponse({ type: SellerBalanceDto })
  balance(@CurrentUser() user: AuthUser): Promise<SellerBalanceDto> {
    return this.ledger.balance(user.id);
  }

  @Get('ledger')
  @ApiOkResponse({ type: LedgerEntryListDto })
  async ledgerEntries(
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ): Promise<LedgerEntryListDto> {
    const { items, total } = await this.entries.list(user.id, query);
    return paginate(
      items.map((entry) => LedgerEntryDto.from(entry)),
      total,
      query,
    );
  }

  @Get('payouts')
  @ApiOkResponse({ type: PayoutListDto })
  async payoutHistory(
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ): Promise<PayoutListDto> {
    const { items, total } = await this.payouts.list(user.id, query);
    return paginate(
      items.map((payout) => PayoutDto.from(payout)),
      total,
      query,
    );
  }
}
