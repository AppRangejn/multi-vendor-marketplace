import {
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
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { OrderListQueryDto } from '../dto/order-input.dto.js';
import { OrderDto, OrderListDto } from '../dto/order-response.dto.js';
import { OrdersService } from '../services/orders.service.js';

@ApiTags('orders')
@ApiBearerAuth()
@Roles(ROLE.CUSTOMER)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOkResponse({ type: OrderListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: OrderListQueryDto,
  ): Promise<OrderListDto> {
    return this.orders.listForCustomer(user.id, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: OrderDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderDto> {
    return this.orders.getForCustomer(user.id, id);
  }

  @Post(':id/seller-orders/:sellerOrderId/confirm-receipt')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: OrderDto,
    description: 'The shipped seller order is completed by the buyer',
  })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  confirmReceipt(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sellerOrderId', ParseUUIDPipe) sellerOrderId: string,
  ): Promise<OrderDto> {
    return this.orders.confirmReceipt(user.id, id, sellerOrderId);
  }
}
