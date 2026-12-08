import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { OrderListQueryDto } from '../dto/order-input.dto.js';
import { AdminOrderDto, AdminOrderListDto } from '../dto/order-response.dto.js';
import { OrdersService } from '../services/orders.service.js';

@ApiTags('admin / orders')
@ApiBearerAuth()
@Roles(ROLE.ADMIN)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOkResponse({ type: AdminOrderListDto })
  list(@Query() query: OrderListQueryDto): Promise<AdminOrderListDto> {
    return this.orders.listAll(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: AdminOrderDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminOrderDto> {
    return this.orders.getAny(id);
  }
}
