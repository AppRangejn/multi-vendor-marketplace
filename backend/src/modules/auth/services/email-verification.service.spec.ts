import type { ConfigService } from '@nestjs/config';
import { ERROR_CODE } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { Mailer } from '#infrastructure/mailer/mailer.port.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { UsersRepository } from '#modules/users/repositories/users.repository.js';
import type { EmailVerificationTokensRepository } from '../repositories/email-verification-tokens.repository.js';
import {
  EmailVerificationService,
  hashVerificationToken,
} from './email-verification.service.js';

const NOW = new Date('2026-12-10T12:00:00Z');
const DAY_MS = 24 * 60 * 60_000;

const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  email: 'jane@example.com',
  emailVerified: false,
  ...overrides,
});

function setup() {
  const tx = {} as PrismaTransactionClient;
  const prisma = {
    $transaction: vi.fn((work: (client: unknown) => unknown) => work(tx)),
  };
  const users = { findById: vi.fn(), update: vi.fn() };
  const tokens = {
    replace: vi.fn(),
    findByHash: vi.fn(),
    consume: vi.fn().mockResolvedValue(true),
  };
  const outbox = { append: vi.fn() };
  const mailer = { send: vi.fn() };
  const config = { get: vi.fn().mockReturnValue('http://localhost:8080') };
  const service = new EmailVerificationService(
    prisma as unknown as PrismaService,
    users as unknown as UsersRepository,
    tokens as unknown as EmailVerificationTokensRepository,
    outbox as unknown as OutboxWriter,
    mailer as unknown as Mailer,
    config as unknown as ConfigService<Env, true>,
  );
  return { service, tx, users, tokens, outbox, mailer };
}

const sentToken = (mailer: { send: ReturnType<typeof vi.fn> }): string => {
  const [{ text }] = mailer.send.mock.calls[0] as [{ text: string }];
  const link = new URL(/https?:\/\/\S+/.exec(text)![0]);
  return link.searchParams.get('token')!;
};

describe('EmailVerificationService', () => {
  it('queues a verification request through the outbox', async () => {
    const { service, tx, outbox } = setup();
    await service.request(tx, { id: 'user-1' });
    expect(outbox.append).toHaveBeenCalledWith(tx, {
      type: 'user.email_verification_requested',
      aggregateType: 'user',
      aggregateId: 'user-1',
      payload: { userId: 'user-1' },
    });
  });

  it('stores only the hash of the token and mails a link to the frontend', async () => {
    const { service, tx, users, tokens, mailer } = setup();
    users.findById.mockResolvedValue(user());

    await service.issueAndSend('user-1', tx, NOW);

    const token = sentToken(mailer);
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(tokens.replace).toHaveBeenCalledWith(
      {
        userId: 'user-1',
        tokenHash: hashVerificationToken(token),
        expiresAt: new Date(NOW.getTime() + DAY_MS),
      },
      tx,
    );
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'jane@example.com',
        text: expect.stringContaining(
          'http://localhost:8080/verify-email?token=',
        ),
      }),
    );
  });

  it('sends nothing when the email is already verified', async () => {
    const { service, tx, users, tokens, mailer } = setup();
    users.findById.mockResolvedValue(user({ emailVerified: true }));
    await service.issueAndSend('user-1', tx, NOW);
    expect(tokens.replace).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('verifies the email with a valid token and consumes it', async () => {
    const { service, tx, users, tokens } = setup();
    tokens.findByHash.mockResolvedValue({
      id: 'token-1',
      userId: 'user-1',
      expiresAt: new Date(NOW.getTime() + 1_000),
    });

    await service.verify('raw-token', NOW);

    expect(tokens.findByHash).toHaveBeenCalledWith(
      hashVerificationToken('raw-token'),
      tx,
    );
    expect(tokens.consume).toHaveBeenCalledWith('token-1', tx);
    expect(users.update).toHaveBeenCalledWith(
      'user-1',
      { emailVerified: true },
      tx,
    );
  });

  it.each([
    ['unknown', null, true],
    ['expired', { id: 'token-1', userId: 'user-1', expiresAt: NOW }, true],
    [
      'already used',
      {
        id: 'token-1',
        userId: 'user-1',
        expiresAt: new Date(NOW.getTime() + 1_000),
      },
      false,
    ],
  ])('rejects an %s token', async (_label, row, consumed) => {
    const { service, users, tokens } = setup();
    tokens.findByHash.mockResolvedValue(row);
    tokens.consume.mockResolvedValue(consumed);

    await expect(service.verify('raw-token', NOW)).rejects.toMatchObject({
      code: ERROR_CODE.EMAIL_VERIFICATION_TOKEN_INVALID,
    });
    expect(users.update).not.toHaveBeenCalled();
  });

  it('refuses to resend once the email is verified', async () => {
    const { service, users, outbox } = setup();
    users.findById.mockResolvedValue(user({ emailVerified: true }));
    await expect(service.resend('user-1')).rejects.toMatchObject({
      code: ERROR_CODE.EMAIL_ALREADY_VERIFIED,
    });
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('queues a new email on resend for an unverified user', async () => {
    const { service, tx, users, outbox } = setup();
    users.findById.mockResolvedValue(user());
    await service.resend('user-1');
    expect(outbox.append).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ aggregateId: 'user-1' }),
    );
  });
});
