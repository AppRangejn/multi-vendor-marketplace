import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { CartProductRemovedHandler } from './handlers/cart-product-removed.handler.js';
import { CartRestoreHandler } from './handlers/cart-restore.handler.js';
import { CartRepository } from './repositories/cart.repository.js';
import { CartRestoreService } from './services/cart-restore.service.js';

@Module({
  providers: [
    CartRepository,
    CartRestoreService,
    CartProductRemovedHandler,
    CartRestoreHandler,
  ],
})
export class CartWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly removed: CartProductRemovedHandler,
    private readonly restore: CartRestoreHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.removed);
    this.registry.register(this.restore);
  }
}
