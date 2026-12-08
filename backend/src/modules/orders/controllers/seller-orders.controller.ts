import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ROLE, SELLER_ORDER_ACTION } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import {
  IdempotencyKey,
  Idempotent,
} from '#common/decorators/idempotent.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  CancelSellerOrderDto,
  RefundItemsDto,
  SellerOrderListQueryDto,
} from '../dto/order-input.dto.js';
import {
  SellerOrderDto,
  SellerOrderListDto,
} from '../dto/order-response.dto.js';
import { RefundsService } from '../services/refunds.service.js';
import { SellerOrdersService } from '../services/seller-orders.service.js';

@ApiTags('seller / orders')
@ApiBearerAuth()
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.SELLER)
@Controller('seller/orders')
export class SellerOrdersController {
  constructor(
    private readonly sellerOrders: SellerOrdersService,
    private readonly refunds: RefundsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: SellerOrderListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: SellerOrderListQueryDto,
  ): Promise<SellerOrderListDto> {
    return this.sellerOrders.list(user.id, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: SellerOrderDto })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerOrderDto> {
    return this.sellerOrders.get(user.id, id);
  }

  @Post(':id/process')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerOrderDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  process(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerOrderDto> {
    return this.sellerOrders.transition(
      user.id,
      id,
      SELLER_ORDER_ACTION.PROCESS,
    );
  }

  @Post(':id/ship')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerOrderDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  ship(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerOrderDto> {
    return this.sellerOrders.transition(user.id, id, SELLER_ORDER_ACTION.SHIP);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerOrderDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerOrderDto> {
    return this.sellerOrders.transition(
      user.id,
      id,
      SELLER_ORDER_ACTION.COMPLETE,
    );
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerOrderDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelSellerOrderDto,
  ): Promise<SellerOrderDto> {
    return this.sellerOrders.transition(
      user.id,
      id,
      SELLER_ORDER_ACTION.CANCEL,
      dto.reason,
    );
  }

  @Post(':id/refunds')
  @HttpCode(HttpStatus.OK)
  @Idempotent()
  @ApiOkResponse({ type: SellerOrderDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  refund(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: RefundItemsDto,
  ): Promise<SellerOrderDto> {
    return this.refunds.refundItems(user.id, id, dto, idempotencyKey);
  }
}
