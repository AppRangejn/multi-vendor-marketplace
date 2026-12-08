import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ROLE, THROTTLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import {
  IdempotencyKey,
  Idempotent,
} from '#common/decorators/idempotent.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { CheckoutDto } from '../dto/order-input.dto.js';
import { OrderDto } from '../dto/order-response.dto.js';
import { CheckoutService } from '../services/checkout.service.js';

@ApiTags('checkout')
@ApiBearerAuth()
@Roles(ROLE.CUSTOMER)
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post()
  @Throttle({ default: THROTTLE.CHECKOUT })
  @Idempotent()
  @ApiCreatedResponse({ type: OrderDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  place(
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: CheckoutDto,
  ): Promise<OrderDto> {
    return this.checkout.checkout(user.id, idempotencyKey, dto);
  }
}
