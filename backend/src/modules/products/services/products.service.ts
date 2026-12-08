import { Injectable } from '@nestjs/common';
import {
  AUCTION_LOT_STOCK,
  AUCTION_TERMS_EDITABLE_STATUSES,
  DOMAIN_EVENT,
  ERROR_CODE,
  PRODUCT_EDITABLE_STATUSES,
  PRODUCT_STATUS,
  PRODUCT_SUBMITTABLE_STATUSES,
  PRODUCT_TYPE,
  type ProductStatus,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import {
  BusinessRuleException,
  ConflictStateException,
  EntityNotFoundException,
  ForbiddenActionException,
} from '#common/exceptions/app.exception.js';
import type { Prisma } from '#generated/prisma/client.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { SellerProfilesRepository } from '#modules/sellers/repositories/seller-profiles.repository.js';
import type {
  CreateProductDto,
  ProductStatusQueryDto,
  UpdateProductDto,
} from '../dto/product-input.dto.js';
import {
  SellerProductDto,
  type SellerProductListDto,
} from '../dto/product-response.dto.js';
import {
  type ProductWithDetails,
  ProductsRepository,
} from '../repositories/products.repository.js';
import { ProductEvents } from './product-events.js';
import {
  assertAuctionNotEnded,
  assertAuctionSchedule,
  assertAuctionUnlocked,
  assertTransition,
} from './product-rules.js';

const CONTENT_FIELDS = ['title', 'description', 'categoryId'] as const;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsRepository,
    private readonly sellers: SellerProfilesRepository,
    private readonly events: ProductEvents,
    private readonly cache: CacheService,
  ) {}

  async list(
    sellerId: string,
    query: ProductStatusQueryDto,
  ): Promise<SellerProductListDto> {
    const { items, total } = await this.products.list(
      { sellerId, ...(query.status ? { status: query.status } : {}) },
      query,
      'desc',
    );
    return paginate(
      items.map((p) => SellerProductDto.from(p)),
      total,
      query,
    );
  }

  async get(sellerId: string, id: string): Promise<SellerProductDto> {
    return SellerProductDto.from(await this.requireOwned(sellerId, id));
  }

  async create(
    sellerId: string,
    dto: CreateProductDto,
  ): Promise<SellerProductDto> {
    await this.assertApprovedSeller(sellerId);
    const data = this.creationData(sellerId, dto);

    return this.prisma.$transaction(async (tx) => {
      await this.assertCategory(dto.categoryId, tx);
      const product = await this.products.create(data, tx);
      await this.events.changed(tx, product, DOMAIN_EVENT.PRODUCT_CREATED);
      return SellerProductDto.from(product);
    });
  }

  async update(
    sellerId: string,
    id: string,
    dto: UpdateProductDto,
  ): Promise<SellerProductDto> {
    await this.assertApprovedSeller(sellerId);
    return this.afterCommit(
      id,
      this.prisma.$transaction(async (tx) => {
        const current = await this.requireOwned(sellerId, id, tx);
        if (dto.version !== current.version)
          throw this.staleVersion(current.version);
        if (!PRODUCT_EDITABLE_STATUSES.includes(current.status)) {
          throw new ConflictStateException(
            ERROR_CODE.PRODUCT_NOT_EDITABLE,
            `Product is ${current.status} and cannot be edited right now`,
          );
        }
        this.assertFieldsMatchType(current.type, dto);
        if (current.auction && current.auction.bidsCount > 0) {
          throw new ConflictStateException(
            ERROR_CODE.AUCTION_LOCKED,
            'A lot cannot be edited once it has bids',
          );
        }
        if (dto.categoryId && dto.categoryId !== current.categoryId) {
          await this.assertCategory(dto.categoryId, tx);
        }

        const contentChanged = CONTENT_FIELDS.some(
          (field) => dto[field] !== undefined && dto[field] !== current[field],
        );
        const status: ProductStatus =
          contentChanged && current.status === PRODUCT_STATUS.ACTIVE
            ? PRODUCT_STATUS.PENDING_MODERATION
            : current.status;

        if (dto.auction)
          await this.updateAuctionTerms(current, dto.auction, tx);

        const updated = await this.products.updateIfVersion(
          id,
          dto.version,
          PRODUCT_EDITABLE_STATUSES,
          {
            title: dto.title,
            description: dto.description,
            categoryId: dto.categoryId,
            price: dto.price,
            stock: dto.stock,
            status,
            ...(status !== current.status ? { moderationNote: null } : {}),
          },
          tx,
        );
        if (!updated) throw this.staleVersion(current.version);

        return this.finish(
          tx,
          sellerId,
          id,
          DOMAIN_EVENT.PRODUCT_UPDATED,
          current,
        );
      }),
    );
  }

  submit(sellerId: string, id: string): Promise<SellerProductDto> {
    return this.transition(
      sellerId,
      id,
      PRODUCT_STATUS.PENDING_MODERATION,
      (current) => {
        if (!PRODUCT_SUBMITTABLE_STATUSES.includes(current.status)) {
          throw new ConflictStateException(
            ERROR_CODE.INVALID_STATUS_TRANSITION,
            `A ${current.status} product cannot be submitted for moderation`,
          );
        }
        assertAuctionNotEnded(current.auction);
      },
    );
  }

  archive(sellerId: string, id: string): Promise<SellerProductDto> {
    return this.transition(sellerId, id, PRODUCT_STATUS.ARCHIVED, (current) =>
      assertAuctionUnlocked(current.auction),
    );
  }

  async remove(sellerId: string, id: string): Promise<void> {
    await this.afterCommit(
      id,
      this.prisma.$transaction(async (tx) => {
        const current = await this.requireOwned(sellerId, id, tx);
        if (current.status === PRODUCT_STATUS.PENDING_MODERATION) {
          throw new ConflictStateException(
            ERROR_CODE.PRODUCT_NOT_EDITABLE,
            'Product is under moderation',
          );
        }
        assertAuctionUnlocked(current.auction);
        const removed = await this.products.updateIfVersion(
          id,
          current.version,
          [current.status],
          { deletedAt: new Date(), status: PRODUCT_STATUS.ARCHIVED },
          tx,
        );
        if (!removed) throw this.staleVersion(current.version);

        const product = await tx.product.findUniqueOrThrow({ where: { id } });
        await this.events.changed(
          tx,
          product,
          DOMAIN_EVENT.PRODUCT_DELETED,
          current,
        );
      }),
    );
  }

  private async transition(
    sellerId: string,
    id: string,
    to: ProductStatus,
    guard: (current: ProductWithDetails) => void,
  ): Promise<SellerProductDto> {
    await this.assertApprovedSeller(sellerId);
    return this.afterCommit(
      id,
      this.prisma.$transaction(async (tx) => {
        const current = await this.requireOwned(sellerId, id, tx);
        assertTransition(current.status, to);
        guard(current);
        const changed = await this.products.updateIfVersion(
          id,
          current.version,
          [current.status],
          {
            status: to,
            ...(to === PRODUCT_STATUS.PENDING_MODERATION
              ? { moderationNote: null }
              : {}),
          },
          tx,
        );
        if (!changed) throw this.staleVersion(current.version);
        return this.finish(
          tx,
          sellerId,
          id,
          DOMAIN_EVENT.PRODUCT_UPDATED,
          current,
        );
      }),
    );
  }

  private async afterCommit<T>(id: string, work: Promise<T>): Promise<T> {
    const result = await work;
    await this.cache.invalidateProduct(id);
    return result;
  }

  private async finish(
    tx: PrismaTransactionClient,
    sellerId: string,
    id: string,
    type: typeof DOMAIN_EVENT.PRODUCT_UPDATED,
    previous: ProductWithDetails,
  ): Promise<SellerProductDto> {
    const product = (await this.products.findOwned(id, sellerId, tx))!;
    await this.events.changed(tx, product, type, previous);
    return SellerProductDto.from(product);
  }

  private creationData(
    sellerId: string,
    dto: CreateProductDto,
  ): Prisma.ProductUncheckedCreateInput {
    const base = {
      sellerId,
      categoryId: dto.categoryId,
      type: dto.type,
      title: dto.title,
      description: dto.description,
    };

    if (dto.type === PRODUCT_TYPE.FIXED_PRICE) {
      if (dto.auction)
        throw this.typeMismatch('auction terms are only for AUCTION products');
      if (dto.price === undefined)
        throw this.typeMismatch('price is required for FIXED_PRICE products');
      return { ...base, price: dto.price, stock: dto.stock ?? 0 };
    }

    if (dto.price !== undefined || dto.stock !== undefined) {
      throw this.typeMismatch(
        'AUCTION products take their price from bids and have a single lot',
      );
    }
    if (!dto.auction)
      throw this.typeMismatch(
        'auction terms are required for AUCTION products',
      );

    const schedule = {
      startsAt: dto.auction.startsAt
        ? new Date(dto.auction.startsAt)
        : new Date(),
      endsAt: new Date(dto.auction.endsAt),
    };
    assertAuctionSchedule(schedule);
    return {
      ...base,
      stock: AUCTION_LOT_STOCK,
      auction: {
        create: {
          startPrice: dto.auction.startPrice,
          bidStep: dto.auction.bidStep,
          currentPrice: dto.auction.startPrice,
          ...schedule,
        },
      },
    };
  }

  private assertFieldsMatchType(type: string, dto: UpdateProductDto): void {
    if (type === PRODUCT_TYPE.FIXED_PRICE && dto.auction) {
      throw this.typeMismatch('auction terms are only for AUCTION products');
    }
    if (
      type === PRODUCT_TYPE.AUCTION &&
      (dto.price !== undefined || dto.stock !== undefined)
    ) {
      throw this.typeMismatch(
        'price and stock of AUCTION products cannot be set',
      );
    }
  }

  private async updateAuctionTerms(
    current: ProductWithDetails,
    terms: NonNullable<UpdateProductDto['auction']>,
    tx: PrismaTransactionClient,
  ): Promise<void> {
    if (
      !AUCTION_TERMS_EDITABLE_STATUSES.includes(current.status) ||
      !current.auction
    ) {
      throw new ConflictStateException(
        ERROR_CODE.AUCTION_LOCKED,
        'Auction terms can only change while the product is not live',
      );
    }
    const startPrice = terms.startPrice ?? current.auction.startPrice;
    const schedule = {
      startsAt: terms.startsAt
        ? new Date(terms.startsAt)
        : current.auction.startsAt,
      endsAt: terms.endsAt ? new Date(terms.endsAt) : current.auction.endsAt,
    };
    if (terms.startsAt || terms.endsAt) assertAuctionSchedule(schedule);
    await this.products.updateAuction(
      current.id,
      {
        startPrice,
        currentPrice: startPrice,
        bidStep: terms.bidStep ?? current.auction.bidStep,
        ...schedule,
      },
      tx,
    );
  }

  private async requireOwned(
    sellerId: string,
    id: string,
    tx?: PrismaTransactionClient,
  ): Promise<ProductWithDetails> {
    const product = await this.products.findOwned(id, sellerId, tx);
    if (!product) throw new EntityNotFoundException('Product');
    return product;
  }

  private async assertApprovedSeller(sellerId: string): Promise<void> {
    if (!(await this.sellers.findApproved(sellerId))) {
      throw new ForbiddenActionException(
        'Only approved sellers can manage products',
        ERROR_CODE.SELLER_NOT_APPROVED,
      );
    }
  }

  private async assertCategory(
    categoryId: string,
    tx: PrismaTransactionClient,
  ) {
    const category = await tx.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw new BusinessRuleException(
        ERROR_CODE.NOT_FOUND,
        'Category not found',
        {
          categoryId,
        },
      );
    }
  }

  private typeMismatch(message: string): BusinessRuleException {
    return new BusinessRuleException(ERROR_CODE.PRODUCT_TYPE_MISMATCH, message);
  }

  private staleVersion(version: number): ConflictStateException {
    return new ConflictStateException(
      ERROR_CODE.STALE_VERSION,
      'Product was modified concurrently, reload and retry',
      { currentVersion: version },
    );
  }
}
