import { hash, verify } from 'argon2';
import { ERROR_CODE, ROLE } from '#common/constants/index.js';
import { Prisma } from '#generated/prisma/client.js';
import type { UsersRepository } from '#modules/users/repositories/users.repository.js';
import type { UsersService } from '#modules/users/services/users.service.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import { AuthService } from './auth.service.js';
import type { EmailVerificationService } from './email-verification.service.js';
import type { TokenService } from './token.service.js';

const user = async (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  email: 'jane@example.com',
  name: 'Jane',
  roles: [ROLE.CUSTOMER],
  emailVerified: false,
  passwordHash: await hash('Password123!'),
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

function setup() {
  const users = {
    create: vi.fn(),
    findByEmail: vi.fn(),
    replacePasswordHash: vi.fn().mockResolvedValue(true),
  };
  const usersService = { getById: vi.fn() };
  const tokens = {
    signAccessToken: vi
      .fn()
      .mockResolvedValue({ accessToken: 'access', expiresIn: 900 }),
    issueRefreshToken: vi.fn().mockResolvedValue('refresh'),
    rotateRefreshToken: vi.fn(),
    replaceAllRefreshTokens: vi.fn().mockResolvedValue('fresh-refresh'),
    revokeAccessTokens: vi.fn(),
  };
  const tx = { name: 'tx' };
  const prisma = {
    $transaction: vi.fn((work: (client: unknown) => unknown) => work(tx)),
  };
  const verification = { request: vi.fn() };
  const service = new AuthService(
    users as unknown as UsersRepository,
    usersService as unknown as UsersService,
    tokens as unknown as TokenService,
    prisma as unknown as PrismaService,
    verification as unknown as EmailVerificationService,
  );
  return { service, users, usersService, tokens, verification, tx };
}

describe('AuthService', () => {
  it('hashes the password on registration and opens a session', async () => {
    const { service, users } = setup();
    users.create.mockImplementation(async (data) => user(data));
    const session = await service.register(
      { email: 'jane@example.com', password: 'Password123!', name: 'Jane' },
      {},
    );
    const [data] = users.create.mock.calls[0] as [{ passwordHash: string }];
    expect(data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(session.refreshToken).toBe('refresh');
    expect(session.response).toMatchObject({
      accessToken: 'access',
      tokenType: 'Bearer',
      user: { email: 'jane@example.com', hasPassword: true },
    });
    expect(session.response.user).not.toHaveProperty('passwordHash');
  });

  it('creates the user unverified and requests verification in the same transaction', async () => {
    const { service, users, verification, tx } = setup();
    users.create.mockImplementation(async (data) => user(data));
    await service.register(
      { email: 'jane@example.com', password: 'Password123!', name: 'Jane' },
      {},
    );
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({ emailVerified: false }),
      tx,
    );
    expect(verification.request).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ email: 'jane@example.com' }),
    );
  });

  it('maps a duplicate email to EMAIL_TAKEN', async () => {
    const { service, users } = setup();
    users.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.register(
        { email: 'a@b.c', password: 'Password123!', name: 'A' },
        {},
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.EMAIL_TAKEN, status: 409 });
  });

  it('logs in with the right password', async () => {
    const { service, users } = setup();
    users.findByEmail.mockResolvedValue(await user());
    const session = await service.login(
      { email: 'jane@example.com', password: 'Password123!' },
      {},
    );
    expect(session.response.accessToken).toBe('access');
  });

  it.each([
    ['wrong password', async () => user()],
    ['unknown email', async () => null],
    ['passwordless Google account', async () => user({ passwordHash: null })],
  ])('rejects login for %s with INVALID_CREDENTIALS', async (_, row) => {
    const { service, users, tokens } = setup();
    users.findByEmail.mockResolvedValue(await row());
    await expect(
      service.login({ email: 'jane@example.com', password: 'nope-nope' }, {}),
    ).rejects.toMatchObject({
      code: ERROR_CODE.INVALID_CREDENTIALS,
      status: 401,
    });
    expect(tokens.issueRefreshToken).not.toHaveBeenCalled();
  });

  it('reloads the user on refresh so role changes reach the new access token', async () => {
    const { service, tokens, usersService } = setup();
    tokens.rotateRefreshToken.mockResolvedValue({
      userId: 'user-1',
      refreshToken: 'next',
    });
    usersService.getById.mockResolvedValue(
      await user({ roles: [ROLE.CUSTOMER, ROLE.SELLER] }),
    );
    const session = await service.refresh('old', {});
    expect(session.refreshToken).toBe('next');
    expect(tokens.signAccessToken).toHaveBeenCalledWith(
      expect.objectContaining({ roles: [ROLE.CUSTOMER, ROLE.SELLER] }),
    );
  });

  describe('changePassword', () => {
    const meta = { ip: '127.0.0.1' };

    it('requires the current password when one is set', async () => {
      const { service, usersService, users } = setup();
      usersService.getById.mockResolvedValue(await user());
      await expect(
        service.changePassword(
          'user-1',
          { newPassword: 'NewPassword1!' },
          meta,
        ),
      ).rejects.toMatchObject({ code: ERROR_CODE.CURRENT_PASSWORD_INVALID });
      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'wrong-password', newPassword: 'NewPassword1!' },
          meta,
        ),
      ).rejects.toMatchObject({ code: ERROR_CODE.CURRENT_PASSWORD_INVALID });
      expect(users.replacePasswordHash).not.toHaveBeenCalled();
    });

    it('changes the password and replaces every refresh session', async () => {
      const { service, usersService, users, tokens, tx } = setup();
      const existing = await user();
      usersService.getById.mockResolvedValue(existing);
      const session = await service.changePassword(
        'user-1',
        { currentPassword: 'Password123!', newPassword: 'NewPassword1!' },
        meta,
      );
      const [id, expected, next, client] = users.replacePasswordHash.mock
        .calls[0] as [string, string, string, unknown];
      expect([id, expected, client]).toEqual([
        'user-1',
        existing.passwordHash,
        tx,
      ]);
      expect(await verify(next, 'NewPassword1!')).toBe(true);
      expect(tokens.replaceAllRefreshTokens).toHaveBeenCalledWith(
        'user-1',
        meta,
        tx,
      );
      expect(session.refreshToken).toBe('fresh-refresh');
      expect(session.response.user.hasPassword).toBe(true);
      expect(tokens.revokeAccessTokens).toHaveBeenCalledWith(
        'user-1',
        expect.any(Date),
      );
      expect(
        tokens.revokeAccessTokens.mock.invocationCallOrder[0],
      ).toBeLessThan(tokens.signAccessToken.mock.invocationCallOrder[0]!);
    });

    it('sets a first password without the current one', async () => {
      const { service, usersService, users } = setup();
      usersService.getById.mockResolvedValue(
        await user({ passwordHash: null, emailVerified: true }),
      );
      const session = await service.changePassword(
        'user-1',
        { newPassword: 'NewPassword1!' },
        meta,
      );
      expect(users.replacePasswordHash.mock.calls[0]?.[1]).toBeNull();
      expect(session.response.user.hasPassword).toBe(true);
    });

    it('rejects when the password changed concurrently', async () => {
      const { service, usersService, users, tokens } = setup();
      usersService.getById.mockResolvedValue(
        await user({ passwordHash: null }),
      );
      users.replacePasswordHash.mockResolvedValue(false);
      await expect(
        service.changePassword(
          'user-1',
          { newPassword: 'NewPassword1!' },
          meta,
        ),
      ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
      expect(tokens.replaceAllRefreshTokens).not.toHaveBeenCalled();
      expect(tokens.revokeAccessTokens).not.toHaveBeenCalled();
    });
  });
});
