import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AUTH, ERROR_CODE, ROLE, type Role } from '#common/constants/index.js';
import { UnauthorizedException } from '#common/exceptions/app.exception.js';
import type {
  AuthUser,
  ClientMeta,
} from '#common/types/auth-user.interface.js';
import type { Env } from '#config/env.schema.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { RefreshTokensRepository } from '../repositories/refresh-tokens.repository.js';
import { AccessRevocationService } from './access-revocation.service.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: Role[];
  iatMs: number;
}

interface VerifiedAccessTokenPayload extends Omit<AccessTokenPayload, 'iatMs'> {
  iat: number;
  exp: number;
  iatMs?: number;
}

export interface AccessSession {
  user: AuthUser;
  issuedAt: Date;
  expiresAt: Date;
}

export interface AccessToken {
  accessToken: string;
  expiresIn: number;
}

export interface RotatedRefreshToken {
  userId: string;
  refreshToken: string;
}

class ConcurrentRotationError extends Error {}

const KNOWN_ROLES = new Set<string>(Object.values(ROLE));

const isAccessTokenPayload = (
  value: unknown,
): value is VerifiedAccessTokenPayload => {
  const payload = value as Partial<VerifiedAccessTokenPayload> | null;
  return (
    typeof payload?.sub === 'string' &&
    typeof payload.iat === 'number' &&
    typeof payload.exp === 'number' &&
    (payload.iatMs === undefined || typeof payload.iatMs === 'number') &&
    typeof payload.email === 'string' &&
    Array.isArray(payload.roles) &&
    payload.roles.every((role) => KNOWN_ROLES.has(role))
  );
};

export const hashRefreshToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly revocation: AccessRevocationService,
  ) {}

  get refreshTokenTtlMs(): number {
    return (
      this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * 86_400_000
    );
  }

  async signAccessToken(user: AuthUser): Promise<AccessToken> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      roles: user.roles,
      iatMs: Date.now(),
    };
    return {
      accessToken: await this.jwt.signAsync(payload),
      expiresIn: this.config.get('JWT_ACCESS_TTL', { infer: true }),
    };
  }

  async verifyAccessToken(token: string): Promise<AuthUser> {
    return (await this.verifyAccessSession(token)).user;
  }

  async verifyAccessSession(token: string): Promise<AccessSession> {
    let payload: unknown;
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw this.invalidAccessToken();
    }
    if (!isAccessTokenPayload(payload)) throw this.invalidAccessToken();
    const issuedAt = new Date(payload.iatMs ?? payload.iat * 1000);
    if (await this.revocation.isRevoked(payload.sub, issuedAt)) {
      throw this.invalidAccessToken();
    }
    return {
      user: { id: payload.sub, email: payload.email, roles: payload.roles },
      issuedAt,
      expiresAt: new Date(payload.exp * 1000),
    };
  }

  revokeAccessTokens(userId: string, issuedBefore: Date): Promise<void> {
    return this.revocation.revokeIssuedBefore(userId, issuedBefore);
  }

  async issueRefreshToken(
    userId: string,
    meta: ClientMeta,
    db?: PrismaTransactionClient,
  ): Promise<string> {
    const token = this.generateRefreshToken();
    await this.refreshTokens.create(
      {
        userId,
        tokenHash: hashRefreshToken(token),
        familyId: randomUUID(),
        expiresAt: this.refreshExpiry(),
        meta,
      },
      db,
    );
    return token;
  }

  async replaceAllRefreshTokens(
    userId: string,
    meta: ClientMeta,
    db: PrismaTransactionClient,
  ): Promise<string> {
    await this.refreshTokens.revokeAllForUser(userId, db);
    return this.issueRefreshToken(userId, meta, db);
  }

  async rotateRefreshToken(
    token: string,
    meta: ClientMeta,
  ): Promise<RotatedRefreshToken> {
    const current = await this.refreshTokens.findByHash(
      hashRefreshToken(token),
    );
    if (!current) throw this.invalidRefreshToken();

    if (current.revokedAt) {
      if (current.replacedById) await this.reuseDetected(current.familyId);
      throw this.invalidRefreshToken();
    }
    if (current.expiresAt.getTime() <= Date.now()) {
      throw this.invalidRefreshToken();
    }

    const next = this.generateRefreshToken();
    const rotated = await this.prisma
      .$transaction(async (tx) => {
        const created = await this.refreshTokens.create(
          {
            userId: current.userId,
            tokenHash: hashRefreshToken(next),
            familyId: current.familyId,
            expiresAt: this.refreshExpiry(),
            meta,
          },
          tx,
        );
        const claimed = await this.refreshTokens.markRotated(
          current.id,
          created.id,
          tx,
        );
        if (!claimed) throw new ConcurrentRotationError();
        return created;
      })
      .catch(async (error: unknown) => {
        if (error instanceof ConcurrentRotationError) {
          await this.reuseDetected(current.familyId);
        }
        throw error;
      });

    return { userId: rotated.userId, refreshToken: next };
  }

  async revokeRefreshToken(token: string): Promise<void> {
    const current = await this.refreshTokens.findByHash(
      hashRefreshToken(token),
    );
    if (current) await this.refreshTokens.revoke(current.id);
  }

  private async reuseDetected(familyId: string): Promise<never> {
    await this.refreshTokens.revokeFamily(familyId);
    throw new UnauthorizedException(
      'Refresh token reuse detected, session revoked',
      ERROR_CODE.REFRESH_TOKEN_REUSED,
    );
  }

  private generateRefreshToken(): string {
    return randomBytes(AUTH.REFRESH_TOKEN_BYTES).toString('base64url');
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.refreshTokenTtlMs);
  }

  private invalidRefreshToken(): UnauthorizedException {
    return new UnauthorizedException(
      'Refresh token is invalid or expired',
      ERROR_CODE.REFRESH_TOKEN_INVALID,
    );
  }

  private invalidAccessToken(): UnauthorizedException {
    return new UnauthorizedException(
      'Access token is invalid or expired',
      ERROR_CODE.ACCESS_TOKEN_INVALID,
    );
  }
}
