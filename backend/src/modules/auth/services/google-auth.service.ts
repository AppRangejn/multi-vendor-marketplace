import { Injectable } from '@nestjs/common';
import {
  AUTH_PROVIDER,
  ERROR_CODE,
  USER_LIMITS,
} from '#common/constants/index.js';
import { ForbiddenActionException } from '#common/exceptions/app.exception.js';
import type { User } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { UsersRepository } from '#modules/users/repositories/users.repository.js';
import { AuthIdentitiesRepository } from '../repositories/auth-identities.repository.js';
import { RefreshTokensRepository } from '../repositories/refresh-tokens.repository.js';

export interface GoogleProfile {
  providerUserId: string;
  email?: string;
  emailVerified: boolean;
  name: string;
}

@Injectable()
export class GoogleAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersRepository,
    private readonly identities: AuthIdentitiesRepository,
    private readonly refreshTokens: RefreshTokensRepository,
  ) {}

  async resolveUser(profile: GoogleProfile): Promise<User> {
    const identity = await this.identities.findByProvider(
      AUTH_PROVIDER.GOOGLE,
      profile.providerUserId,
    );
    if (identity) return identity.user;

    if (!profile.email || !profile.emailVerified) {
      throw new ForbiddenActionException(
        'Google account email is not verified',
        ERROR_CODE.OAUTH_EMAIL_NOT_VERIFIED,
      );
    }
    const email = profile.email.toLowerCase();

    return this.prisma.$transaction(async (tx) => {
      const existing = await this.users.findByEmail(email, tx);
      const user = existing
        ? await this.claimExistingAccount(existing, tx)
        : await this.users.create(
            {
              email,
              name:
                profile.name.trim().slice(0, USER_LIMITS.NAME_MAX_LENGTH) ||
                email.slice(0, USER_LIMITS.NAME_MAX_LENGTH),
              passwordHash: null,
              emailVerified: true,
            },
            tx,
          );

      await this.identities.create(
        {
          userId: user.id,
          provider: AUTH_PROVIDER.GOOGLE,
          providerUserId: profile.providerUserId,
          email,
        },
        tx,
      );
      return user;
    });
  }

  private async claimExistingAccount(
    user: User,
    tx: PrismaTransactionClient,
  ): Promise<User> {
    if (user.emailVerified) return user;
    await this.refreshTokens.revokeAllForUser(user.id, tx);
    return this.users.update(
      user.id,
      { emailVerified: true, passwordHash: null },
      tx,
    );
  }
}
