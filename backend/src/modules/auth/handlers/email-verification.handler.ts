import { Injectable } from '@nestjs/common';
import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
import type {
  DomainEvent,
  DomainEventHandler,
} from '#common/types/domain-event.interface.js';
import { InboxService } from '#infrastructure/outbox/inbox.service.js';
import { EmailVerificationService } from '../services/email-verification.service.js';

interface VerificationRequestedPayload extends Record<string, unknown> {
  userId: string;
}

@Injectable()
export class EmailVerificationHandler implements DomainEventHandler<VerificationRequestedPayload> {
  readonly consumer = 'auth.email-verification';
  readonly queue = QUEUE.NOTIFICATIONS;
  readonly events = [DOMAIN_EVENT.USER_EMAIL_VERIFICATION_REQUESTED];

  constructor(
    private readonly inbox: InboxService,
    private readonly verification: EmailVerificationService,
  ) {}

  async handle(
    event: DomainEvent<VerificationRequestedPayload>,
  ): Promise<void> {
    await this.inbox.processOnce(this.consumer, event, (tx) =>
      this.verification.issueAndSend(event.payload.userId, tx),
    );
  }
}
