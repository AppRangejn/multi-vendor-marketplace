import { CART_ITEM_PROBLEM } from '@/constants/cart';
import type { Cart, CartItem, CartLinePreview } from '@/types/cart';

const purchasable = (item: CartItem) => item.problem === null;

export function recalculate(cart: Cart): void {
  cart.sellers = cart.sellers.filter((group) => group.items.length > 0);
  let total = 0;
  let count = 0;
  for (const group of cart.sellers) {
    group.subtotal = 0;
    for (const item of group.items) {
      item.lineTotal = item.unitPrice * item.quantity;
      if (purchasable(item)) group.subtotal += item.lineTotal;
      count += item.quantity;
    }
    total += group.subtotal;
  }
  cart.total = total;
  cart.itemsCount = count;
  cart.checkoutReady =
    cart.sellers.length > 0 &&
    cart.sellers.every((group) => group.items.every(purchasable));
}

export function setLineQuantity(
  cart: Cart,
  productId: string,
  quantity: number,
  preview?: CartLinePreview,
): void {
  const existing = findLine(cart, productId);
  if (existing) {
    existing.quantity = quantity;
    if (
      existing.problem === CART_ITEM_PROBLEM.INSUFFICIENT_STOCK &&
      quantity <= existing.availableStock
    ) {
      existing.problem = null;
    }
  } else if (preview) {
    let group = cart.sellers.find(
      (candidate) => candidate.sellerId === preview.sellerId,
    );
    if (!group) {
      group = {
        sellerId: preview.sellerId,
        storeName: preview.storeName,
        items: [],
        subtotal: 0,
      };
      cart.sellers.push(group);
    }
    group.items.push({
      productId: preview.productId,
      title: preview.title,
      unitPrice: preview.unitPrice,
      quantity,
      lineTotal: preview.unitPrice * quantity,
      availableStock: preview.availableStock,
      problem: null,
      addedAt: new Date().toISOString(),
    });
  }
  recalculate(cart);
}

export function removeLine(cart: Cart, productId: string): void {
  for (const group of cart.sellers) {
    group.items = group.items.filter((item) => item.productId !== productId);
  }
  recalculate(cart);
}

export function findLine(
  cart: Cart | undefined,
  productId: string,
): CartItem | undefined {
  for (const group of cart?.sellers ?? []) {
    const item = group.items.find(
      (candidate) => candidate.productId === productId,
    );
    if (item) return item;
  }
  return undefined;
}

export const emptyCart = (): Cart => ({
  sellers: [],
  itemsCount: 0,
  total: 0,
  currency: 'UAH',
  checkoutReady: false,
});
