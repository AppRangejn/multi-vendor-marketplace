import { createHash } from 'node:crypto';
import { PRODUCT_STATUS } from '#common/constants/index.js';
import type { ProductSearchDocument } from '#infrastructure/search/search-engine.port.js';
import type { CategoryTree } from '#modules/categories/services/category-tree.js';
import type { ProductWithDetails } from '#modules/products/repositories/products.repository.js';

export const isIndexable = (product: ProductWithDetails): boolean =>
  product.status === PRODUCT_STATUS.ACTIVE && product.deletedAt === null;

export function toSearchDocument(
  product: ProductWithDetails,
  tree: CategoryTree,
): ProductSearchDocument {
  return {
    id: product.id,
    title: product.title,
    description: product.description,
    type: product.type,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    categoryPath: tree.path(product.categoryId).map((category) => category.id),
    sellerId: product.sellerId,
    sellerName: product.seller.storeName,
    price: product.auction?.currentPrice ?? product.price ?? 0,
    rating: Number(product.ratingAvg),
    ratingCount: product.ratingCount,
    inStock: product.stock > 0,
    createdAt: product.createdAt.getTime(),
    version: product.version,
  };
}

export const ABSENT_FINGERPRINT = 'absent';

export const searchFingerprint = ({
  version: _version,
  ...document
}: ProductSearchDocument): string =>
  createHash('sha256').update(JSON.stringify(document)).digest('base64url');
