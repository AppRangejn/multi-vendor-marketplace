import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ROLE, THROTTLE } from '#common/constants/index.js';
import {
  CurrentUser,
  Viewer,
} from '#common/decorators/current-user.decorator.js';
import {
  IdempotencyKey,
  Idempotent,
} from '#common/decorators/idempotent.decorator.js';
import { OptionalAuth } from '#common/decorators/optional-auth.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { OrderDto } from '#modules/orders/dto/order-response.dto.js';
import {
  AuctionDto,
  BidDto,
  BidResultDto,
  PlaceBidDto,
} from '../dto/auction.dto.js';
import { AuctionsService } from '../services/auctions.service.js';
import { BiddingService } from '../services/bidding.service.js';

@ApiTags('auctions')
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Controller('auctions')
export class AuctionsController {
  constructor(
    private readonly auctions: AuctionsService,
    private readonly bidding: BiddingService,
  ) {}

  @OptionalAuth()
  @Get(':productId')
  @ApiOkResponse({ type: AuctionDto })
  view(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Viewer() viewer: AuthUser | undefined,
  ): Promise<AuctionDto> {
    return this.auctions.view(productId, viewer?.id);
  }

  @OptionalAuth()
  @Get(':productId/bids')
  @ApiOkResponse({ type: [BidDto] })
  bids(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Viewer() viewer: AuthUser | undefined,
  ): Promise<BidDto[]> {
    return this.auctions.recentBids(productId, viewer?.id);
  }

  @Post(':productId/bids')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @Roles(ROLE.CUSTOMER)
  @Throttle({ default: THROTTLE.BID })
  @Idempotent()
  @ApiCreatedResponse({ type: BidResultDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  placeBid(
    @CurrentUser() user: AuthUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: PlaceBidDto,
  ): Promise<BidResultDto> {
    return this.bidding.placeBid(
      user.id,
      productId,
      dto.amount,
      idempotencyKey,
    );
  }

  @Post(':productId/checkout')
  @ApiBearerAuth()
  @Roles(ROLE.CUSTOMER)
  @Throttle({ default: THROTTLE.CHECKOUT })
  @Idempotent()
  @ApiCreatedResponse({ type: OrderDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  checkout(
    @CurrentUser() user: AuthUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<OrderDto> {
    return this.auctions.checkout(user.id, productId, idempotencyKey);
  }
}
