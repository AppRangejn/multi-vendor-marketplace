import type { Cart } from '@/types/cart';
import type { CustomerSellerOrder, Dispute, Order } from '@/types/order';
import { recalculate } from '@/utils/cart';
import type { Auction } from '@/types/auction';
import type { CatalogPage, CategoryNode, Product } from '@/types/catalog';
import type { AuthResponse } from '@/types/auth';
import type { SellerOrder, SellerProduct } from '@/types/seller';

export const authResponse = (accessToken = 'access-1'): AuthResponse => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: 'user-1',
    email: 'buyer@example.test',
    name: 'Buyer',
    roles: ['CUSTOMER'],
    emailVerified: true,
    hasPassword: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
});

export const product = (overrides: Partial<Product> = {}): Product => ({
  id: '11111111-1111-4111-8111-111111111111',
  type: 'FIXED_PRICE',
  title: 'Лампа',
  description: 'Настільна лампа',
  price: 250000,
  stock: 12,
  inStock: true,
  version: 3,
  seller: { id: '22222222-2222-4222-8222-222222222222', storeName: 'Світло' },
  category: {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Дім',
    slug: 'home',
  },
  rating: { average: 4.5, count: 2 },
  auction: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

export const catalogPage = (items: Product[]): CatalogPage => ({
  items,
  meta: { total: items.length, limit: 20, offset: 0 },
  facets: { categoryId: {}, sellerId: {}, type: {}, inStock: {} },
  degraded: false,
});

export const categories = (): CategoryNode[] => [
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Дім',
    slug: 'home',
    parentId: null,
    children: [],
  },
];

export const auction = (overrides: Partial<Auction> = {}): Auction => ({
  productId: '44444444-4444-4444-8444-444444444444',
  title: 'Вінтажний годинник',
  sellerId: '22222222-2222-4222-8222-222222222222',
  status: 'ACTIVE',
  round: 1,
  startPrice: 100000,
  bidStep: 5000,
  currentPrice: 120000,
  minNextBid: 125000,
  bidsCount: 3,
  leadingBidderId: '55555555-5555-4555-8555-555555555555',
  winnerId: null,
  checkoutDeadline: null,
  startsAt: '2026-12-01T00:00:00.000Z',
  endsAt: new Date(Date.now() + 3_600_000).toISOString(),
  serverTime: new Date().toISOString(),
  version: 5,
  ...overrides,
});

export const cart = (overrides: Partial<Cart> = {}): Cart => {
  const value: Cart = {
    sellers: [
      {
        sellerId: 'seller-a',
        storeName: 'Світло',
        subtotal: 0,
        items: [
          {
            productId: '11111111-1111-4111-8111-111111111111',
            title: 'Лампа',
            unitPrice: 2500,
            quantity: 2,
            lineTotal: 0,
            availableStock: 5,
            problem: null,
            addedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
      },
      {
        sellerId: 'seller-b',
        storeName: 'Меблі',
        subtotal: 0,
        items: [
          {
            productId: '66666666-6666-4666-8666-666666666666',
            title: 'Стілець',
            unitPrice: 4000,
            quantity: 1,
            lineTotal: 0,
            availableStock: 3,
            problem: null,
            addedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
      },
    ],
    itemsCount: 0,
    total: 0,
    currency: 'UAH',
    checkoutReady: true,
    ...overrides,
  };
  recalculate(value);
  return value;
};

export const order = (overrides: Partial<Order> = {}): Order => ({
  id: 'order-1',
  status: 'PENDING_PAYMENT',
  totalAmount: 9000,
  refundedAmount: 0,
  currency: 'UAH',
  hasCancellations: false,
  createdAt: '2026-12-09T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  ...overrides,
});

export const sellerOrder = (
  overrides: Partial<CustomerSellerOrder> = {},
): CustomerSellerOrder => ({
  id: 'so-1',
  status: 'COMPLETED',
  subtotal: 5000,
  refundedAmount: 0,
  cancelReason: null,
  shippedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  completedAt: new Date(Date.now() - 86_400_000).toISOString(),
  cancelledAt: null,
  items: [
    {
      id: 'item-1',
      productId: '11111111-1111-4111-8111-111111111111',
      title: 'Лампа',
      unitPrice: 2500,
      quantity: 2,
      refundedQuantity: 0,
      lineTotal: 5000,
      isAuctionWin: false,
    },
  ],
  seller: { id: 'seller-a', storeName: 'Світло' },
  ...overrides,
});

export const dispute = (overrides: Partial<Dispute> = {}): Dispute => ({
  id: 'd-1',
  sellerOrderId: 'so-1',
  orderId: 'order-1',
  sellerId: 'seller-a',
  customerId: 'user-1',
  status: 'OPEN',
  reason: 'Не працює',
  resolution: null,
  refundAmount: null,
  resolutionNote: null,
  resolvedAt: null,
  createdAt: '2026-12-09T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  ...overrides,
});

export const sellerProduct = (
  overrides: Partial<SellerProduct> = {},
): SellerProduct => ({
  ...product(),
  status: 'DRAFT',
  moderationNote: null,
  ...overrides,
});

export const sellerOrderDetail = (
  overrides: Partial<SellerOrder> = {},
): SellerOrder => ({
  id: 'so-1',
  orderId: 'order-1',
  sellerId: 'seller-a',
  customerId: 'customer-1',
  status: 'NEW',
  subtotal: 5000,
  refundedAmount: 0,
  commissionBps: 500,
  commissionAmount: 250,
  netAmount: 4750,
  cancelReason: null,
  shippedAt: null,
  completedAt: null,
  cancelledAt: null,
  items: [
    {
      id: 'item-1',
      productId: '11111111-1111-4111-8111-111111111111',
      title: 'Лампа',
      unitPrice: 2500,
      quantity: 2,
      refundedQuantity: 0,
      lineTotal: 5000,
      isAuctionWin: false,
    },
  ],
  version: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});
