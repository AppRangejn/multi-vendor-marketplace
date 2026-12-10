import { Injectable } from '@nestjs/common';
import {
  PRODUCT_STATUS,
  WS_CHANNEL,
  type WsChannel,
} from '#common/constants/index.js';
import { EntityNotFoundException } from '#common/exceptions/app.exception.js';
import { AuctionsService } from '#modules/bidding/services/auctions.service.js';
import { ProductsRepository } from '#modules/products/repositories/products.repository.js';

export interface ProductSnapshot {
  productId: string;
  status: string;
  stock: number;
  price: number | null;
  available: boolean;
  version: number;
}

@Injectable()
export class RealtimeSnapshotsService {
  constructor(
    private readonly products: ProductsRepository,
    private readonly auctions: AuctionsService,
  ) {}

  snapshot(channel: WsChannel, id: string, viewerId?: string): Promise<object> {
    return channel === WS_CHANNEL.AUCTION
      ? this.auctions.view(id, viewerId)
      : this.product(id);
  }

  private async product(id: string): Promise<ProductSnapshot> {
    const product = await this.products.findById(id);
    if (product?.status !== PRODUCT_STATUS.ACTIVE) {
      throw new EntityNotFoundException('Product');
    }
    return {
      productId: product.id,
      status: product.status,
      stock: product.stock,
      price: product.price,
      available: true,
      version: product.version,
    };
  }
}
