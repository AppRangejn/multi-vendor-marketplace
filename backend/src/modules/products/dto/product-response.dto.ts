import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AUCTION_STATUS,
  type AuctionStatus,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
  type ProductStatus,
  type ProductType,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import type { ProductWithDetails } from '../repositories/products.repository.js';

export class ProductAuctionDto {
  @ApiProperty() startPrice: number;
  @ApiProperty() bidStep: number;
  @ApiProperty() currentPrice: number;
  @ApiProperty() minNextBid: number;
  @ApiProperty() bidsCount: number;
  @ApiProperty() startsAt: Date;
  @ApiProperty() endsAt: Date;
  @ApiProperty({ enum: Object.values(AUCTION_STATUS) }) status: AuctionStatus;
}

export class ProductSellerDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() storeName: string;
}

export class ProductCategoryDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiProperty() slug: string;
}

export class ProductRatingDto {
  @ApiProperty({ minimum: 0, maximum: 5 }) average: number;
  @ApiProperty() count: number;
}

export class PublicProductDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: Object.values(PRODUCT_TYPE) }) type: ProductType;
  @ApiProperty() title: string;
  @ApiProperty() description: string;
  @ApiProperty({ nullable: true, type: Number, description: 'Minor units' })
  price: number | null;
  @ApiProperty() stock: number;
  @ApiProperty() inStock: boolean;
  @ApiProperty() version: number;
  @ApiProperty({ type: ProductSellerDto }) seller: ProductSellerDto;
  @ApiProperty({ type: ProductCategoryDto }) category: ProductCategoryDto;
  @ApiProperty({ type: ProductRatingDto }) rating: ProductRatingDto;
  @ApiPropertyOptional({ type: ProductAuctionDto, nullable: true })
  auction: ProductAuctionDto | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static from(product: ProductWithDetails): PublicProductDto {
    const { auction } = product;
    return {
      id: product.id,
      type: product.type,
      title: product.title,
      description: product.description,
      price: product.price,
      stock: product.stock,
      inStock: product.stock > 0,
      version: product.version,
      seller: {
        id: product.seller.userId,
        storeName: product.seller.storeName,
      },
      category: product.category,
      rating: {
        average: Number(product.ratingAvg),
        count: product.ratingCount,
      },
      auction: auction
        ? {
            startPrice: auction.startPrice,
            bidStep: auction.bidStep,
            currentPrice: auction.currentPrice,
            minNextBid:
              auction.bidsCount > 0
                ? auction.currentPrice + auction.bidStep
                : auction.startPrice,
            bidsCount: auction.bidsCount,
            startsAt: auction.startsAt,
            endsAt: auction.endsAt,
            status: auction.status,
          }
        : null,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }
}

export class SellerProductDto extends PublicProductDto {
  @ApiProperty({ enum: Object.values(PRODUCT_STATUS) }) status: ProductStatus;
  @ApiProperty({ nullable: true, type: String }) moderationNote: string | null;

  static override from(product: ProductWithDetails): SellerProductDto {
    return Object.assign(PublicProductDto.from(product), {
      status: product.status,
      moderationNote: product.moderationNote,
    });
  }
}

export class SellerProductListDto {
  @ApiProperty({ type: [SellerProductDto] }) items: SellerProductDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
