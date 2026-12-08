import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { CartProductRemovedHandler } from './handlers/cart-product-removed.handler.js';
import { CartRepository } from './repositories/cart.repository.js';

@Module({
  providers: [CartRepository, CartProductRemovedHandler],
})
export class CartWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly handler: CartProductRemovedHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.handler);
  }
}
