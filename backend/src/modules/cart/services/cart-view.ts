import {
  CART_ITEM_PROBLEM,
  type CartItemProblem,
  CURRENCY,
  PRODUCT_STATUS,
  PRODUCT_TYPE,
} from '#common/constants/index.js';
import type {
  CartDto,
  CartItemDto,
  CartSellerGroupDto,
} from '../dto/cart.dto.js';
import type { CartItemWithProduct } from '../repositories/cart.repository.js';

export function cartItemProblem(
  item: CartItemWithProduct,
  userId: string,
): CartItemProblem | null {
  const { product } = item;
  if (
    product.deletedAt !== null ||
    product.status !== PRODUCT_STATUS.ACTIVE ||
    product.type !== PRODUCT_TYPE.FIXED_PRICE ||
    product.price === null
  ) {
    return CART_ITEM_PROBLEM.UNAVAILABLE;
  }
  if (product.sellerId === userId) return CART_ITEM_PROBLEM.OWN_PRODUCT;
  if (item.quantity > product.stock)
    return CART_ITEM_PROBLEM.INSUFFICIENT_STOCK;
  return null;
}

export function buildCartView(
  items: readonly CartItemWithProduct[],
  userId: string,
): CartDto {
  const groups = new Map<string, CartSellerGroupDto>();
  let ready = items.length > 0;

  for (const item of items) {
    const { product } = item;
    const problem = cartItemProblem(item, userId);
    if (problem) ready = false;
    const unitPrice = product.price ?? 0;
    const line: CartItemDto = {
      productId: product.id,
      title: product.title,
      unitPrice,
      quantity: item.quantity,
      lineTotal: unitPrice * item.quantity,
      availableStock:
        problem === CART_ITEM_PROBLEM.UNAVAILABLE ? 0 : product.stock,
      problem,
      addedAt: item.addedAt,
    };

    let group = groups.get(product.sellerId);
    if (!group) {
      group = {
        sellerId: product.sellerId,
        storeName: product.seller.storeName,
        items: [],
        subtotal: 0,
      };
      groups.set(product.sellerId, group);
    }
    group.items.push(line);
    if (!problem) group.subtotal += line.lineTotal;
  }

  const sellers = [...groups.values()];
  return {
    sellers,
    itemsCount: items.length,
    total: sellers.reduce((sum, group) => sum + group.subtotal, 0),
    currency: CURRENCY,
    checkoutReady: ready,
  };
}
