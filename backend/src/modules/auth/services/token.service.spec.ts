import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ERROR_CODE, ROLE } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { RefreshTokensRepository } from '../repositories/refresh-tokens.repository.js';
import type { AccessRevocationService } from './access-revocation.service.js';
import { hashRefreshToken, TokenService } from './token.service.js';

const SECRET = 'x'.repeat(32);
const config = {
  get: (key: keyof Env) =>
    ({ JWT_ACCESS_TTL: 900, REFRESH_TOKEN_TTL_DAYS: 7 })[key as string],
} as unknown as ConfigService<Env, true>;

const stored = (overrides: Record<string, unknown> = {}) => ({
  id: 'token-1',
  userId: 'user-1',
  familyId: 'family-1',
  expiresAt: new Date(Date.now() + 60_000),
  revokedAt: null,
  replacedById: null,
  ...overrides,
});

function setup() {
  const repo = {
    findByHash: vi.fn(),
    create: vi.fn().mockResolvedValue({ id: 'token-2', userId: 'user-1' }),
    markRotated: vi.fn().mockResolvedValue(true),
    revoke: vi.fn(),
    revokeFamily: vi.fn(),
  };
  const prisma = {
    $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn({})),
  };
  const revocation = {
    isRevoked: vi.fn().mockResolvedValue(false),
    revokeIssuedBefore: vi.fn(),
  };
  const jwt = new JwtService({
    secret: SECRET,
    signOptions: { expiresIn: 900 },
  });
  const service = new TokenService(
    jwt,
    config,
    prisma as unknown as PrismaService,
    repo as unknown as RefreshTokensRepository,
    revocation as unknown as AccessRevocationService,
  );
  return { service, repo, jwt, revocation };
}

describe('TokenService', () => {
  it('signs and verifies an access token round-trip', async () => {
    const { service } = setup();
    const user = { id: 'user-1', email: 'a@b.c', roles: [ROLE.CUSTOMER] };
    const { accessToken, expiresIn } = await service.signAccessToken(user);
    expect(expiresIn).toBe(900);
    await expect(service.verifyAccessToken(accessToken)).resolves.toEqual(user);
  });

  it('exposes when a verified access token expires', async () => {
    const { service } = setup();
    const user = { id: 'user-1', email: 'a@b.c', roles: [ROLE.CUSTOMER] };
    const before = Math.floor(Date.now() / 1000) * 1000;
    const { accessToken } = await service.signAccessToken(user);
    const session = await service.verifyAccessSession(accessToken);
    expect(session.user).toEqual(user);
    expect(session.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 900_000,
    );
    expect(session.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 900_000,
    );
  });

  it('rejects a token signed with another secret', async () => {
    const { service } = setup();
    const forged = await new JwtService({ secret: 'y'.repeat(32) }).signAsync({
      sub: 'user-1',
      email: 'a@b.c',
      roles: [ROLE.ADMIN],
    });
    await expect(service.verifyAccessToken(forged)).rejects.toMatchObject({
      code: ERROR_CODE.ACCESS_TOKEN_INVALID,
    });
  });

  it('rejects a validly signed token with an unknown role', async () => {
    const { service, jwt } = setup();
    const token = await jwt.signAsync({
      sub: 'user-1',
      email: 'a@b.c',
      roles: ['ROOT'],
    });
    await expect(service.verifyAccessToken(token)).rejects.toMatchObject({
      code: ERROR_CODE.ACCESS_TOKEN_INVALID,
    });
  });

  it('rejects an access token issued before a revocation', async () => {
    const { service, revocation } = setup();
    const user = { id: 'user-1', email: 'a@b.c', roles: [ROLE.CUSTOMER] };
    const before = Date.now();
    const { accessToken } = await service.signAccessToken(user);
    revocation.isRevoked.mockResolvedValue(true);
    await expect(service.verifyAccessToken(accessToken)).rejects.toMatchObject({
      code: ERROR_CODE.ACCESS_TOKEN_INVALID,
    });
    const [userId, issuedAt] = revocation.isRevoked.mock.calls[0] as [
      string,
      Date,
    ];
    expect(userId).toBe('user-1');
    expect(issuedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(issuedAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('falls back to the second-precision iat for older tokens', async () => {
    const { service, jwt, revocation } = setup();
    const token = await jwt.signAsync({
      sub: 'user-1',
      email: 'a@b.c',
      roles: [ROLE.CUSTOMER],
    });
    const session = await service.verifyAccessSession(token);
    expect(session.issuedAt.getTime() % 1000).toBe(0);
    expect(revocation.isRevoked).toHaveBeenCalledWith(
      'user-1',
      session.issuedAt,
    );
  });

  it('delegates access token revocation', async () => {
    const { service, revocation } = setup();
    const at = new Date();
    await service.revokeAccessTokens('user-1', at);
    expect(revocation.revokeIssuedBefore).toHaveBeenCalledWith('user-1', at);
  });

  it('stores only the hash of an issued refresh token', async () => {
    const { service, repo } = setup();
    const token = await service.issueRefreshToken('user-1', {});
    const [data] = repo.create.mock.calls[0] as [{ tokenHash: string }];
    expect(data.tokenHash).toBe(hashRefreshToken(token));
    expect(data.tokenHash).not.toContain(token);
  });

  it('rotates an active refresh token within the same family', async () => {
    const { service, repo } = setup();
    repo.findByHash.mockResolvedValue(stored());
    const result = await service.rotateRefreshToken('old', {});

    expect(result.userId).toBe('user-1');
    expect(result.refreshToken).not.toBe('old');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: 'family-1' }),
      expect.anything(),
    );
    expect(repo.markRotated).toHaveBeenCalledWith(
      'token-1',
      'token-2',
      expect.anything(),
    );
  });

  it('revokes the whole family when a rotated token is replayed', async () => {
    const { service, repo } = setup();
    repo.findByHash.mockResolvedValue(
      stored({ revokedAt: new Date(), replacedById: 'token-2' }),
    );
    await expect(service.rotateRefreshToken('old', {})).rejects.toMatchObject({
      code: ERROR_CODE.REFRESH_TOKEN_REUSED,
    });
    expect(repo.revokeFamily).toHaveBeenCalledWith('family-1');
  });

  it('treats a lost rotation race as reuse', async () => {
    const { service, repo } = setup();
    repo.findByHash.mockResolvedValue(stored());
    repo.markRotated.mockResolvedValue(false);
    await expect(service.rotateRefreshToken('old', {})).rejects.toMatchObject({
      code: ERROR_CODE.REFRESH_TOKEN_REUSED,
    });
    expect(repo.revokeFamily).toHaveBeenCalledWith('family-1');
  });

  it.each([
    ['unknown', undefined],
    ['logged out', stored({ revokedAt: new Date() })],
    ['expired', stored({ expiresAt: new Date(Date.now() - 1) })],
  ])(
    'rejects a %s refresh token without revoking the family',
    async (_, row) => {
      const { service, repo } = setup();
      repo.findByHash.mockResolvedValue(row ?? null);
      await expect(service.rotateRefreshToken('old', {})).rejects.toMatchObject(
        {
          code: ERROR_CODE.REFRESH_TOKEN_INVALID,
        },
      );
      expect(repo.revokeFamily).not.toHaveBeenCalled();
      expect(repo.create).not.toHaveBeenCalled();
    },
  );
});
