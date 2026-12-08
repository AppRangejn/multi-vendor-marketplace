import { Injectable } from '@nestjs/common';
import { EntityNotFoundException } from '#common/exceptions/app.exception.js';
import { PublicProductDto } from '../dto/product-response.dto.js';
import {
  type ProductWithDetails,
  ProductsRepository,
} from '../repositories/products.repository.js';

@Injectable()
export class CatalogService {
  constructor(private readonly products: ProductsRepository) {}

  async product(id: string): Promise<PublicProductDto> {
    return PublicProductDto.from(await this.requireLive(id));
  }

  async similar(id: string): Promise<PublicProductDto[]> {
    const product = await this.requireLive(id);
    const similar = await this.products.findSimilar(product);
    return similar.map((p) => PublicProductDto.from(p));
  }

  private async requireLive(id: string): Promise<ProductWithDetails> {
    const product = await this.products.findLive(id);
    if (!product) throw new EntityNotFoundException('Product');
    return product;
  }
}
