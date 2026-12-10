import { Injectable } from '@nestjs/common';
import type { EmailVerificationToken } from '#generated/prisma/client.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

@Injectable()
export class EmailVerificationTokensRepository {
  replace(
    data: { userId: string; tokenHash: string; expiresAt: Date },
    tx: PrismaTransactionClient,
  ): Promise<EmailVerificationToken> {
    return tx.emailVerificationToken.upsert({
      where: { userId: data.userId },
      create: data,
      update: { tokenHash: data.tokenHash, expiresAt: data.expiresAt },
    });
  }

  findByHash(
    tokenHash: string,
    tx: PrismaTransactionClient,
  ): Promise<EmailVerificationToken | null> {
    return tx.emailVerificationToken.findUnique({ where: { tokenHash } });
  }

  async consume(id: string, tx: PrismaTransactionClient): Promise<boolean> {
    const { count } = await tx.emailVerificationToken.deleteMany({
      where: { id },
    });
    return count === 1;
  }
}
