import { Injectable, Logger } from '@nestjs/common';
import {
  AGGREGATE,
  DISPUTABLE_STATUSES,
  DISPUTE_ACTIVE_STATUSES,
  DISPUTE_RESOLUTION,
  DISPUTE_RULES,
  DISPUTE_STATUS,
  DOMAIN_EVENT,
  ERROR_CODE,
  REFUND_KIND,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import {
  BusinessRuleException,
  ConflictStateException,
  EntityNotFoundException,
  ForbiddenActionException,
} from '#common/exceptions/app.exception.js';
import { isUniqueViolation } from '#common/utils/prisma-errors.js';
import type { Prisma } from '#generated/prisma/client.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import { OrdersRepository } from '#modules/orders/repositories/orders.repository.js';
import {
  type SellerOrderWithDetails,
  SellerOrdersRepository,
} from '#modules/orders/repositories/seller-orders.repository.js';
import {
  type RefundLine,
  RefundsService,
  remainingLines,
} from '#modules/orders/services/refunds.service.js';
import {
  DisputeDto,
  type DisputeListDto,
  type DisputeListQueryDto,
  type DisputeWithOrder,
  type OpenDisputeDto,
  type ResolveDisputeDto,
} from '../dto/dispute.dto.js';
import { DisputesRepository } from '../repositories/disputes.repository.js';

interface Resolution {
  dispute: DisputeDto;
  restockedProductIds: string[];
}

const disputeWindowStart = (sellerOrder: SellerOrderWithDetails) =>
  sellerOrder.completedAt ?? sellerOrder.shippedAt;

@Injectable()
export class DisputesService {
  private readonly logger = new Logger(DisputesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly disputes: DisputesRepository,
    private readonly sellerOrders: SellerOrdersRepository,
    private readonly orders: OrdersRepository,
    private readonly refunds: RefundsService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
  ) {}

  async open(customerId: string, dto: OpenDisputeDto): Promise<DisputeDto> {
    try {
      const dispute = await this.prisma.$transaction(async (tx) => {
        const sellerOrder = await this.sellerOrders.findById(
          dto.sellerOrderId,
          tx,
        );
        if (sellerOrder?.order.customerId !== customerId) {
          throw new EntityNotFoundException('Seller order');
        }
        await this.disputes.lockSellerPayouts(sellerOrder.sellerId, tx);
        await this.assertDisputable(sellerOrder, tx);

        const created = await this.disputes.create(
          {
            sellerOrderId: sellerOrder.id,
            openedById: customerId,
            reason: dto.reason,
          },
          tx,
        );
        await this.outbox.append(
          tx,
          this.event(created, DOMAIN_EVENT.DISPUTE_OPENED),
        );
        return created;
      });
      this.logger.log(
        { disputeId: dispute.id, sellerOrderId: dispute.sellerOrderId },
        'Dispute opened',
      );
      return DisputeDto.from(dispute);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictStateException(
          ERROR_CODE.DISPUTE_ALREADY_OPEN,
          'This seller order already has an open dispute',
        );
      }
      throw error;
    }
  }

  listForCustomer(
    customerId: string,
    query: DisputeListQueryDto,
  ): Promise<DisputeListDto> {
    return this.list({ openedById: customerId }, query);
  }

  getForCustomer(customerId: string, id: string): Promise<DisputeDto> {
    return this.require({ id, openedById: customerId });
  }

  listForSeller(
    sellerId: string,
    query: DisputeListQueryDto,
  ): Promise<DisputeListDto> {
    return this.list({ sellerOrder: { sellerId } }, query);
  }

  getForSeller(sellerId: string, id: string): Promise<DisputeDto> {
    return this.require({ id, sellerOrder: { sellerId } });
  }

  listAll(query: DisputeListQueryDto): Promise<DisputeListDto> {
    return this.list({}, query);
  }

  getAny(id: string): Promise<DisputeDto> {
    return this.require({ id });
  }

  async startReview(adminId: string, id: string): Promise<DisputeDto> {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireForAdmin(adminId, id, tx);
      const updated = await this.disputes.transition(
        id,
        [DISPUTE_STATUS.OPEN],
        { status: DISPUTE_STATUS.UNDER_REVIEW },
        tx,
      );
      if (!updated) throw this.invalidTransition(current.status);
      this.logger.log({ disputeId: id, adminId }, 'Dispute under review');
      return DisputeDto.from(updated);
    });
  }

  async resolve(
    adminId: string,
    id: string,
    dto: ResolveDisputeDto,
  ): Promise<DisputeDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await this.requireForAdmin(adminId, id, tx);
      if (!DISPUTE_ACTIVE_STATUSES.includes(current.status)) {
        throw this.invalidTransition(current.status);
      }
      await this.orders.lock(current.sellerOrder.orderId, tx);
      const sellerOrder = await this.sellerOrders.findById(
        current.sellerOrderId,
        tx,
      );
      if (!sellerOrder) throw new EntityNotFoundException('Seller order');

      let refundAmount = 0;
      let restockedProductIds: string[] = [];
      const lines = this.refundLines(sellerOrder, dto);
      if (lines) {
        const outcome = await this.refunds.refundLocked(
          tx,
          sellerOrder,
          lines,
          {
            kind: REFUND_KIND.DISPUTE,
            reason: dto.note,
            restock: dto.restock,
          },
        );
        refundAmount = outcome.amount;
        restockedProductIds = outcome.restockedProductIds;
      }

      const updated = await this.disputes.transition(
        id,
        DISPUTE_ACTIVE_STATUSES,
        {
          status: DISPUTE_STATUS.RESOLVED,
          resolution: dto.resolution,
          refundAmount: refundAmount > 0 ? refundAmount : null,
          resolutionNote: dto.note,
          resolvedById: adminId,
          resolvedAt: new Date(),
        },
        tx,
      );
      if (!updated) throw this.invalidTransition(current.status);
      await this.outbox.append(
        tx,
        this.event(updated, DOMAIN_EVENT.DISPUTE_RESOLVED, {
          resolution: dto.resolution,
          refundAmount,
        }),
      );
      return {
        dispute: DisputeDto.from(updated),
        restockedProductIds,
      } satisfies Resolution;
    });

    await this.cache.invalidateProducts(result.restockedProductIds);
    this.logger.log(
      {
        disputeId: id,
        adminId,
        resolution: dto.resolution,
        refundAmount: result.dispute.refundAmount,
      },
      'Dispute resolved',
    );
    return result.dispute;
  }

  private refundLines(
    sellerOrder: SellerOrderWithDetails,
    dto: ResolveDisputeDto,
  ): RefundLine[] | undefined {
    if (dto.resolution === DISPUTE_RESOLUTION.REJECTED) return undefined;
    const lines =
      dto.resolution === DISPUTE_RESOLUTION.FULL_REFUND
        ? remainingLines(sellerOrder)
        : this.refunds.linesFor(sellerOrder, dto.items ?? []);
    if (lines.length === 0) {
      throw new ConflictStateException(
        ERROR_CODE.INVALID_STATUS_TRANSITION,
        'Nothing is left to refund on this seller order',
      );
    }
    return lines;
  }

  private async assertDisputable(
    sellerOrder: SellerOrderWithDetails,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    const since = disputeWindowStart(sellerOrder);
    if (!DISPUTABLE_STATUSES.includes(sellerOrder.status) || !since) {
      throw new BusinessRuleException(
        ERROR_CODE.DISPUTE_NOT_ALLOWED,
        `A ${sellerOrder.status} seller order cannot be disputed`,
      );
    }
    const deadline = new Date(since.getTime() + DISPUTE_RULES.OPEN_WINDOW_MS);
    if (deadline.getTime() < Date.now()) {
      throw new BusinessRuleException(
        ERROR_CODE.DISPUTE_NOT_ALLOWED,
        'The dispute window for this seller order has closed',
        { deadline },
      );
    }
    if (await this.disputes.isPaidOut(sellerOrder.id, tx)) {
      throw new BusinessRuleException(
        ERROR_CODE.DISPUTE_NOT_ALLOWED,
        'This seller order has already been paid out',
      );
    }
  }

  private async requireForAdmin(
    adminId: string,
    id: string,
    tx: PrismaTransactionClient,
  ): Promise<DisputeWithOrder> {
    if (!(await this.disputes.lock(id, tx))) {
      throw new EntityNotFoundException('Dispute');
    }
    const dispute = await this.disputes.findOne({ id }, tx);
    if (!dispute) throw new EntityNotFoundException('Dispute');
    if (
      dispute.openedById === adminId ||
      dispute.sellerOrder.sellerId === adminId
    ) {
      throw new ForbiddenActionException(
        'Admins cannot handle disputes they are a party to',
        ERROR_CODE.SELF_MODERATION_FORBIDDEN,
      );
    }
    return dispute;
  }

  private async require(where: Prisma.DisputeWhereInput): Promise<DisputeDto> {
    const dispute = await this.disputes.findOne(where);
    if (!dispute) throw new EntityNotFoundException('Dispute');
    return DisputeDto.from(dispute);
  }

  private async list(
    where: Prisma.DisputeWhereInput,
    query: DisputeListQueryDto,
  ): Promise<DisputeListDto> {
    const { items, total } = await this.disputes.list(
      { ...where, ...(query.status ? { status: query.status } : {}) },
      query,
    );
    return paginate(
      items.map((dispute) => DisputeDto.from(dispute)),
      total,
      query,
    );
  }

  private event(
    dispute: DisputeWithOrder,
    type:
      typeof DOMAIN_EVENT.DISPUTE_OPENED | typeof DOMAIN_EVENT.DISPUTE_RESOLVED,
    extra: Record<string, unknown> = {},
  ) {
    return {
      type,
      aggregateType: AGGREGATE.DISPUTE,
      aggregateId: dispute.id,
      payload: {
        disputeId: dispute.id,
        sellerOrderId: dispute.sellerOrderId,
        orderId: dispute.sellerOrder.orderId,
        sellerId: dispute.sellerOrder.sellerId,
        customerId: dispute.openedById,
        status: dispute.status,
        ...extra,
      },
    };
  }

  private invalidTransition(status: string): ConflictStateException {
    return new ConflictStateException(
      ERROR_CODE.INVALID_STATUS_TRANSITION,
      `A ${status} dispute cannot be changed this way`,
    );
  }
}
