export const CART_ITEM_PROBLEM = {
  UNAVAILABLE: 'UNAVAILABLE',
  OWN_PRODUCT: 'OWN_PRODUCT',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
} as const;

export type CartItemProblem =
  (typeof CART_ITEM_PROBLEM)[keyof typeof CART_ITEM_PROBLEM];

export const CART_ITEM_PROBLEM_TEXT: Readonly<Record<CartItemProblem, string>> =
  {
    [CART_ITEM_PROBLEM.UNAVAILABLE]: 'Товар більше недоступний.',
    [CART_ITEM_PROBLEM.OWN_PRODUCT]: 'Це ваш власний товар.',
    [CART_ITEM_PROBLEM.INSUFFICIENT_STOCK]: 'Недостатньо на складі.',
  };

export const CHECKOUT_LIMITS = {
  MAX_CART_ITEMS: 50,
  MAX_QUANTITY_PER_ITEM: 100,
} as const;
