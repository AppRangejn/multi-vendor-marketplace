import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from '#infrastructure/queue/event-handler.registry.js';
import { UsersRepository } from '#modules/users/repositories/users.repository.js';
import { EmailVerificationHandler } from './handlers/email-verification.handler.js';
import { EmailVerificationTokensRepository } from './repositories/email-verification-tokens.repository.js';
import { EmailVerificationService } from './services/email-verification.service.js';

@Module({
  providers: [
    UsersRepository,
    EmailVerificationTokensRepository,
    EmailVerificationService,
    EmailVerificationHandler,
  ],
})
export class AuthWorkerModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly handler: EmailVerificationHandler,
  ) {}

  onModuleInit(): void {
    this.registry.register(this.handler);
  }
}
