import type { AuctionStatus } from '@/constants/auction';
import type { SellerOrderStatus } from '@/constants/orders';
import type {
  LedgerEntryType,
  PayoutStatus,
  ProductStatus,
  SellerApplicationStatus,
} from '@/constants/seller';
import type { ProductType } from '@/constants/catalog';
import type { Product } from './catalog';
import type { OrderItem } from './order';

export interface SellerApplication {
  userId: string;
  storeName: string;
  description: string | null;
  status: SellerApplicationStatus;
  rejectReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface SellerProduct extends Product {
  status: ProductStatus;
  moderationNote: string | null;
}

export interface AuctionTermsInput {
  startPrice: number;
  bidStep: number;
  startsAt?: string;
  endsAt: string;
}

export interface ProductInput {
  categoryId: string;
  title: string;
  description: string;
  price?: number;
  stock?: number;
}

export interface CreateProductInput extends ProductInput {
  type: ProductType;
  auction?: AuctionTermsInput;
}

export interface UpdateProductInput extends Partial<ProductInput> {
  version: number;
  auction?: Partial<AuctionTermsInput>;
}

export interface SellerOrder {
  id: string;
  orderId: string;
  sellerId: string;
  customerId: string;
  status: SellerOrderStatus;
  subtotal: number;
  refundedAmount: number;
  commissionBps: number;
  commissionAmount: number;
  netAmount: number;
  cancelReason: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  items: OrderItem[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface RefundInput {
  items: { itemId: string; quantity: number }[];
  reason: string;
  restock?: boolean;
}

export interface SalesTotals {
  ordersCount: number;
  unitsSold: number;
  grossAmount: number;
  refundedAmount: number;
  netAmount: number;
  commissionAmount: number;
}

export interface Period {
  from: string;
  to: string;
}

export interface ProductSales {
  productId: string;
  sellerId: string;
  title: string | null;
  unitsSold: number;
  grossAmount: number;
}

export interface SellerAuctionSummary {
  productId: string;
  title: string;
  status: AuctionStatus;
  currentPrice: number;
  bidsCount: number;
  leadingBidderId: string | null;
  endsAt: string;
}

export interface SellerDashboard {
  period: Period;
  sales: SalesTotals;
  earnings: number;
  ordersByStatus: Record<string, number>;
  activeAuctions: SellerAuctionSummary[];
  topProducts: ProductSales[];
}

export interface DailySales extends SalesTotals {
  day: string;
}

export interface ChartWindow {
  period: Period;
  days: DailySales[];
  totals: SalesTotals;
}

export interface SalesChart {
  current: ChartWindow;
  previous: ChartWindow;
  change: {
    netAmount: number | null;
    ordersCount: number | null;
    commissionAmount: number | null;
  };
}

export interface SellerBalance {
  currency: string;
  grossSales: number;
  commission: number;
  refunds: number;
  paidOut: number;
  balance: number;
  availableForPayout: number;
  onHold: number;
}

export interface LedgerEntry {
  id: string;
  type: LedgerEntryType;
  amount: number;
  currency: string;
  sellerOrderId: string | null;
  sellerOrderItemId: string | null;
  payoutId: string | null;
  createdAt: string;
}

export interface Payout {
  id: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  paidAt: string | null;
  createdAt: string;
}

export interface PageArgs {
  limit: number;
  offset: number;
}
