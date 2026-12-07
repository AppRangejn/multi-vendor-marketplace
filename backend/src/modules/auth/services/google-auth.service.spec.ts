import { ERROR_CODE } from '#common/constants/index.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { UsersRepository } from '#modules/users/repositories/users.repository.js';
import type { AuthIdentitiesRepository } from '../repositories/auth-identities.repository.js';
import type { RefreshTokensRepository } from '../repositories/refresh-tokens.repository.js';
import {
  GoogleAuthService,
  type GoogleProfile,
} from './google-auth.service.js';

const profile: GoogleProfile = {
  providerUserId: 'google-sub-1',
  email: 'Jane@Example.com',
  emailVerified: true,
  name: 'Jane',
};

const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  email: 'jane@example.com',
  emailVerified: true,
  passwordHash: 'hash',
  ...overrides,
});

function setup() {
  const users = {
    findByEmail: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue(user({ passwordHash: null })),
    update: vi.fn().mockImplementation((_id, data) => user(data)),
  };
  const identities = {
    findByProvider: vi.fn().mockResolvedValue(null),
    create: vi.fn(),
  };
  const refreshTokens = { revokeAllForUser: vi.fn() };
  const prisma = {
    $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn({})),
  };
  const service = new GoogleAuthService(
    prisma as unknown as PrismaService,
    users as unknown as UsersRepository,
    identities as unknown as AuthIdentitiesRepository,
    refreshTokens as unknown as RefreshTokensRepository,
  );
  return { service, users, identities, refreshTokens };
}

describe('GoogleAuthService', () => {
  it('returns the user of an already linked identity', async () => {
    const { service, identities, users } = setup();
    identities.findByProvider.mockResolvedValue({ user: user() });
    await expect(service.resolveUser(profile)).resolves.toMatchObject({
      id: 'user-1',
    });
    expect(users.findByEmail).not.toHaveBeenCalled();
  });

  it('links Google to an existing verified account by email', async () => {
    const { service, users, identities, refreshTokens } = setup();
    users.findByEmail.mockResolvedValue(user());
    const result = await service.resolveUser(profile);

    expect(users.findByEmail).toHaveBeenCalledWith(
      'jane@example.com',
      expect.anything(),
    );
    expect(result.passwordHash).toBe('hash');
    expect(identities.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        providerUserId: 'google-sub-1',
      }),
      expect.anything(),
    );
    expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('takes over an unverified local account, dropping its password and sessions', async () => {
    const { service, users, refreshTokens } = setup();
    users.findByEmail.mockResolvedValue(user({ emailVerified: false }));
    const result = await service.resolveUser(profile);

    expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith(
      'user-1',
      expect.anything(),
    );
    expect(users.update).toHaveBeenCalledWith(
      'user-1',
      { emailVerified: true, passwordHash: null },
      expect.anything(),
    );
    expect(result).toMatchObject({ emailVerified: true, passwordHash: null });
  });

  it('creates a passwordless verified user when the email is new', async () => {
    const { service, users, identities } = setup();
    await service.resolveUser(profile);
    expect(users.create).toHaveBeenCalledWith(
      {
        email: 'jane@example.com',
        name: 'Jane',
        passwordHash: null,
        emailVerified: true,
      },
      expect.anything(),
    );
    expect(identities.create).toHaveBeenCalled();
  });

  it.each([
    ['unverified', { ...profile, emailVerified: false }],
    ['missing', { ...profile, email: undefined }],
  ])('refuses a Google account with an %s email', async (_, input) => {
    const { service, users } = setup();
    await expect(service.resolveUser(input)).rejects.toMatchObject({
      code: ERROR_CODE.OAUTH_EMAIL_NOT_VERIFIED,
    });
    expect(users.findByEmail).not.toHaveBeenCalled();
  });
});
