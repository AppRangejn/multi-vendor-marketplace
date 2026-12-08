import { Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT,
  ERROR_CODE,
  PRODUCT_STATUS,
  type ProductStatus,
} from '#common/constants/index.js';
import { paginate } from '#common/dto/paginated-response.dto.js';
import {
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type {
  ProductStatusQueryDto,
  RejectProductDto,
} from '../dto/product-input.dto.js';
import {
  SellerProductDto,
  type SellerProductListDto,
} from '../dto/product-response.dto.js';
import { ProductsRepository } from '../repositories/products.repository.js';
import { ProductEvents } from './product-events.js';
import { assertAuctionNotEnded, assertTransition } from './product-rules.js';

@Injectable()
export class ProductModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsRepository,
    private readonly events: ProductEvents,
    private readonly cache: CacheService,
  ) {}

  async list(query: ProductStatusQueryDto): Promise<SellerProductListDto> {
    const { items, total } = await this.products.list(
      { status: query.status ?? PRODUCT_STATUS.PENDING_MODERATION },
      query,
      'asc',
    );
    return paginate(
      items.map((p) => SellerProductDto.from(p)),
      total,
      query,
    );
  }

  approve(id: string): Promise<SellerProductDto> {
    return this.decide(id, PRODUCT_STATUS.ACTIVE, null);
  }

  reject(id: string, dto: RejectProductDto): Promise<SellerProductDto> {
    return this.decide(id, PRODUCT_STATUS.REJECTED, dto.note);
  }

  private async decide(
    id: string,
    to: ProductStatus,
    moderationNote: string | null,
  ): Promise<SellerProductDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await this.products.findById(id, tx);
      if (!current) throw new EntityNotFoundException('Product');
      assertTransition(current.status, to);
      if (to === PRODUCT_STATUS.ACTIVE) assertAuctionNotEnded(current.auction);

      const changed = await this.products.updateIfVersion(
        id,
        current.version,
        [PRODUCT_STATUS.PENDING_MODERATION],
        { status: to, moderationNote },
        tx,
      );
      if (!changed) {
        throw new ConflictStateException(
          ERROR_CODE.STALE_VERSION,
          'Product changed while it was being moderated, reload and retry',
        );
      }
      if (to === PRODUCT_STATUS.ACTIVE && current.auction) {
        await this.products.activateScheduledAuction(id, tx);
      }
      const product = (await this.products.findById(id, tx))!;
      await this.events.changed(
        tx,
        product,
        DOMAIN_EVENT.PRODUCT_UPDATED,
        current,
      );
      return SellerProductDto.from(product);
    });
    await this.cache.invalidateProduct(id);
    return result;
  }
}
