import { Injectable } from '@nestjs/common';
import type { Role } from '#common/constants/index.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import type { User } from '#generated/prisma/client.js';

export interface CreateUserData {
  email: string;
  name: string;
  passwordHash: string | null;
  emailVerified: boolean;
  roles?: Role[];
}

export interface UpdateUserData {
  name?: string;
  passwordHash?: string | null;
  emailVerified?: boolean;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string, db: PrismaTransactionClient = this.prisma) {
    return db.user.findUnique({ where: { id } });
  }

  findByEmail(email: string, db: PrismaTransactionClient = this.prisma) {
    return db.user.findUnique({ where: { email } });
  }

  create(
    data: CreateUserData,
    db: PrismaTransactionClient = this.prisma,
  ): Promise<User> {
    return db.user.create({ data });
  }

  update(
    id: string,
    data: UpdateUserData,
    db: PrismaTransactionClient = this.prisma,
  ): Promise<User> {
    return db.user.update({ where: { id }, data });
  }

  async replacePasswordHash(
    id: string,
    expectedHash: string | null,
    passwordHash: string,
    db: PrismaTransactionClient = this.prisma,
  ): Promise<boolean> {
    const { count } = await db.user.updateMany({
      where: { id, passwordHash: expectedHash },
      data: { passwordHash },
    });
    return count === 1;
  }

  async list(page: { limit: number; offset: number }) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: page.limit,
        skip: page.offset,
      }),
      this.prisma.user.count(),
    ]);
    return { items, total };
  }
}
