import { Injectable } from '@nestjs/common';
import type { AuthProvider } from '#common/constants/index.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export interface CreateAuthIdentityData {
  userId: string;
  provider: AuthProvider;
  providerUserId: string;
  email: string;
}

@Injectable()
export class AuthIdentitiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByProvider(provider: AuthProvider, providerUserId: string) {
    return this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
      include: { user: true },
    });
  }

  create(
    data: CreateAuthIdentityData,
    db: PrismaTransactionClient = this.prisma,
  ) {
    return db.authIdentity.create({ data });
  }
}
