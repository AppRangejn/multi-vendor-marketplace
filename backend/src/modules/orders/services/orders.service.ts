import { Injectable } from '@nestjs/common';
import { paginate } from '#common/dto/paginated-response.dto.js';
import { EntityNotFoundException } from '#common/exceptions/app.exception.js';
import type { OrderListQueryDto } from '../dto/order-input.dto.js';
import {
  AdminOrderDto,
  type AdminOrderListDto,
  OrderDto,
  type OrderListDto,
} from '../dto/order-response.dto.js';
import { OrdersRepository } from '../repositories/orders.repository.js';
import { SellerOrderCompletionService } from './seller-order-completion.service.js';

@Injectable()
export class OrdersService {
  constructor(
    private readonly orders: OrdersRepository,
    private readonly completion: SellerOrderCompletionService,
  ) {}

  async listForCustomer(
    customerId: string,
    query: OrderListQueryDto,
  ): Promise<OrderListDto> {
    const { items, total } = await this.orders.list(
      { customerId, ...(query.status ? { status: query.status } : {}) },
      query,
    );
    return paginate(
      items.map((order) =>
        OrderDto.from(order, this.completion.autoCompleteAfterMs),
      ),
      total,
      query,
    );
  }

  async getForCustomer(customerId: string, id: string): Promise<OrderDto> {
    const order = await this.orders.findForCustomer(id, customerId);
    if (!order) throw new EntityNotFoundException('Order');
    return OrderDto.from(order, this.completion.autoCompleteAfterMs);
  }

  async confirmReceipt(
    customerId: string,
    orderId: string,
    sellerOrderId: string,
  ): Promise<OrderDto> {
    await this.completion.confirmReceipt(customerId, orderId, sellerOrderId);
    return this.getForCustomer(customerId, orderId);
  }

  async listAll(query: OrderListQueryDto): Promise<AdminOrderListDto> {
    const { items, total } = await this.orders.list(
      query.status ? { status: query.status } : {},
      query,
    );
    return paginate(
      items.map((order) => AdminOrderDto.from(order)),
      total,
      query,
    );
  }

  async getAny(id: string): Promise<AdminOrderDto> {
    const order = await this.orders.findById(id);
    if (!order) throw new EntityNotFoundException('Order');
    return AdminOrderDto.from(order);
  }
}
