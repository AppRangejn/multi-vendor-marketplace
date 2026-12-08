import { Injectable } from '@nestjs/common';
import {
  AGGREGATE,
  DOMAIN_EVENT,
  ERROR_CODE,
  ROLE,
  SELLER_APPLICATION_STATUS,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import {
  ConflictStateException,
  EntityNotFoundException,
  ForbiddenActionException,
} from '#common/exceptions/app.exception.js';
import { Prisma, type SellerProfile } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type {
  ApplySellerDto,
  RejectSellerDto,
  SellerApplicationsQueryDto,
} from '../dto/seller-application.dto.js';
import {
  type AdminSellerApplicationListDto,
  PublicSellerDto,
  SellerApplicationDto,
} from '../dto/seller-response.dto.js';
import { SellerProfilesRepository } from '../repositories/seller-profiles.repository.js';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

@Injectable()
export class SellersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: SellerProfilesRepository,
    private readonly outbox: OutboxWriter,
  ) {}

  async apply(
    userId: string,
    dto: ApplySellerDto,
  ): Promise<SellerApplicationDto> {
    const data = {
      storeName: dto.storeName,
      description: dto.description || null,
    };
    const existing = await this.profiles.findByUserId(userId);
    if (existing && existing.status !== SELLER_APPLICATION_STATUS.REJECTED) {
      throw this.applicationExists(existing);
    }

    try {
      if (!existing) {
        return SellerApplicationDto.from(
          await this.profiles.create(userId, data),
        );
      }
      if (!(await this.profiles.resubmit(userId, data))) {
        throw this.applicationExists(await this.profiles.findByUserId(userId));
      }
      return SellerApplicationDto.from(
        (await this.profiles.findByUserId(userId))!,
      );
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const current = await this.profiles.findByUserId(userId);
      if (current && current.status !== SELLER_APPLICATION_STATUS.REJECTED) {
        throw this.applicationExists(current);
      }
      throw new ConflictStateException(
        ERROR_CODE.STORE_NAME_TAKEN,
        'Store name is already taken',
      );
    }
  }

  async myApplication(userId: string): Promise<SellerApplicationDto> {
    const profile = await this.profiles.findByUserId(userId);
    if (!profile) throw new EntityNotFoundException('Seller application');
    return SellerApplicationDto.from(profile);
  }

  async publicProfile(userId: string): Promise<PublicSellerDto> {
    const profile = await this.profiles.findApproved(userId);
    if (!profile) throw new EntityNotFoundException('Seller');
    return PublicSellerDto.from(profile);
  }

  async list(
    query: SellerApplicationsQueryDto,
  ): Promise<AdminSellerApplicationListDto> {
    const { items, total } = await this.profiles.list(
      { status: query.status },
      query,
    );
    return paginate(
      items.map((profile) =>
        Object.assign(SellerApplicationDto.from(profile), {
          user: profile.user,
          reviewedById: profile.reviewedById,
        }),
      ),
      total,
      query,
    );
  }

  approve(adminId: string, userId: string): Promise<SellerApplicationDto> {
    return this.review(adminId, userId, async (tx) => {
      const profile = await this.reviewed(
        tx,
        userId,
        SELLER_APPLICATION_STATUS.APPROVED,
        adminId,
        null,
      );
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (!user.roles.includes(ROLE.SELLER)) {
        await tx.user.update({
          where: { id: userId },
          data: { roles: [...user.roles, ROLE.SELLER] },
        });
      }
      await this.outbox.append(tx, {
        type: DOMAIN_EVENT.SELLER_APPROVED,
        aggregateType: AGGREGATE.SELLER,
        aggregateId: userId,
        payload: { sellerId: userId, storeName: profile.storeName },
      });
      return profile;
    });
  }

  reject(
    adminId: string,
    userId: string,
    dto: RejectSellerDto,
  ): Promise<SellerApplicationDto> {
    return this.review(adminId, userId, async (tx) => {
      const profile = await this.reviewed(
        tx,
        userId,
        SELLER_APPLICATION_STATUS.REJECTED,
        adminId,
        dto.reason,
      );
      await this.outbox.append(tx, {
        type: DOMAIN_EVENT.SELLER_REJECTED,
        aggregateType: AGGREGATE.SELLER,
        aggregateId: userId,
        payload: { sellerId: userId, reason: dto.reason },
      });
      return profile;
    });
  }

  private async review(
    adminId: string,
    userId: string,
    work: (tx: PrismaTransactionClient) => Promise<SellerProfile>,
  ): Promise<SellerApplicationDto> {
    if (adminId === userId) {
      throw new ForbiddenActionException(
        'Admins cannot moderate their own seller application',
        ERROR_CODE.SELF_MODERATION_FORBIDDEN,
      );
    }
    const profile = await this.prisma.$transaction(work);
    return SellerApplicationDto.from(profile);
  }

  private async reviewed(
    tx: PrismaTransactionClient,
    userId: string,
    status:
      | typeof SELLER_APPLICATION_STATUS.APPROVED
      | typeof SELLER_APPLICATION_STATUS.REJECTED,
    reviewedById: string,
    rejectReason: string | null,
  ): Promise<SellerProfile> {
    const changed = await this.profiles.review(
      userId,
      { status, reviewedById, rejectReason },
      tx,
    );
    const profile = await this.profiles.findByUserId(userId, tx);
    if (!profile) throw new EntityNotFoundException('Seller application');
    if (!changed) {
      throw new ConflictStateException(
        ERROR_CODE.INVALID_STATUS_TRANSITION,
        `Application is ${profile.status}, only PENDING applications can be reviewed`,
        { status: profile.status },
      );
    }
    return profile;
  }

  private applicationExists(
    profile: SellerProfile | null,
  ): ConflictStateException {
    return new ConflictStateException(
      ERROR_CODE.SELLER_APPLICATION_EXISTS,
      'Seller application already submitted',
      profile ? { status: profile.status } : undefined,
    );
  }
}
