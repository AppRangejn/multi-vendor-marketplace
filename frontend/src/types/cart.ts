import type { CartItemProblem } from '@/constants/cart';

export interface CartItem {
  productId: string;
  title: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock: number;
  problem: CartItemProblem | null;
  addedAt: string;
}

export interface CartSellerGroup {
  sellerId: string;
  storeName: string;
  items: CartItem[];
  subtotal: number;
}

export interface Cart {
  sellers: CartSellerGroup[];
  itemsCount: number;
  total: number;
  currency: string;
  checkoutReady: boolean;
}

export interface CartLinePreview {
  productId: string;
  title: string;
  unitPrice: number;
  availableStock: number;
  sellerId: string;
  storeName: string;
}
