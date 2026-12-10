import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AGGREGATE,
  AUTH,
  DI_TOKEN,
  DOMAIN_EVENT,
  ERROR_CODE,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import type { Env } from '#config/env.schema.js';
import type { User } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { Mailer } from '#infrastructure/mailer/mailer.port.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { UsersRepository } from '#modules/users/repositories/users.repository.js';
import { EmailVerificationTokensRepository } from '../repositories/email-verification-tokens.repository.js';

export const hashVerificationToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);
  private readonly frontendUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersRepository,
    private readonly tokens: EmailVerificationTokensRepository,
    private readonly outbox: OutboxWriter,
    @Inject(DI_TOKEN.MAILER) private readonly mailer: Mailer,
    config: ConfigService<Env, true>,
  ) {
    this.frontendUrl = config.get('FRONTEND_URL', { infer: true });
  }

  request(tx: PrismaTransactionClient, user: Pick<User, 'id'>): Promise<void> {
    return this.outbox.append(tx, {
      type: DOMAIN_EVENT.USER_EMAIL_VERIFICATION_REQUESTED,
      aggregateType: AGGREGATE.USER,
      aggregateId: user.id,
      payload: { userId: user.id },
    });
  }

  async resend(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const user = await this.users.findById(userId, tx);
      if (!user) throw new EntityNotFoundException('User');
      if (user.emailVerified) {
        throw new ConflictStateException(
          ERROR_CODE.EMAIL_ALREADY_VERIFIED,
          'Email is already verified',
        );
      }
      await this.request(tx, user);
    });
  }

  async issueAndSend(
    userId: string,
    tx: PrismaTransactionClient,
    now = new Date(),
  ): Promise<void> {
    const user = await this.users.findById(userId, tx);
    if (!user || user.emailVerified) return;

    const token = randomBytes(AUTH.EMAIL_VERIFICATION_TOKEN_BYTES).toString(
      'base64url',
    );
    await this.tokens.replace(
      {
        userId,
        tokenHash: hashVerificationToken(token),
        expiresAt: new Date(now.getTime() + AUTH.EMAIL_VERIFICATION_TTL_MS),
      },
      tx,
    );
    const link = new URL(AUTH.FRONTEND_VERIFY_EMAIL_PATH, this.frontendUrl);
    link.searchParams.set('token', token);
    await this.mailer.send({
      to: user.email,
      subject: 'Підтвердіть email',
      text: `Щоб підтвердити email, перейдіть за посиланням (діє 24 години): ${link.toString()}`,
    });
    this.logger.log({ userId }, 'Email verification sent');
  }

  async verify(token: string, now = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.tokens.findByHash(
        hashVerificationToken(token),
        tx,
      );
      if (
        !row ||
        row.expiresAt.getTime() <= now.getTime() ||
        !(await this.tokens.consume(row.id, tx))
      ) {
        throw new BusinessRuleException(
          ERROR_CODE.EMAIL_VERIFICATION_TOKEN_INVALID,
          'The verification link is invalid or has expired',
        );
      }
      await this.users.update(row.userId, { emailVerified: true }, tx);
      this.logger.log({ userId: row.userId }, 'Email verified');
    });
  }
}
