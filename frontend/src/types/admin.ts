import type { DisputeResolution } from '@/constants/orders';
import type { ExportFormat } from '@/constants/admin';
import type { PaginationMeta } from './api';
import type { Order } from './order';
import type {
  Period,
  ProductSales,
  SalesTotals,
  SellerApplication,
  SellerOrder,
} from './seller';

export interface Applicant {
  id: string;
  email: string;
  name: string;
}

export interface AdminSellerApplication extends SellerApplication {
  user: Applicant;
  reviewedById: string | null;
}

export interface Funnel {
  cartsCreated: number;
  ordersPlaced: number;
  ordersPaid: number;
  cartToOrderRate: number;
  paymentSuccessRate: number;
}

export interface PlatformSummary {
  period: Period;
  sales: SalesTotals;
  platformRevenue: number;
  funnel: Funnel;
}

export interface SellerSales extends SalesTotals {
  sellerId: string;
  storeName: string | null;
  sellerEarnings: number;
}

export interface SellerRanking {
  period: Period;
  items: SellerSales[];
  meta: PaginationMeta;
}

export interface TopProducts {
  period: Period;
  items: ProductSales[];
}

export interface TopSellers {
  period: Period;
  items: SellerSales[];
}

export interface PeriodArgs {
  from?: string;
  to?: string;
}

export interface AdminOrder extends Omit<Order, 'sellerOrders'> {
  customerId: string;
  commissionTotal: number;
  sellerOrders: SellerOrder[];
}

export interface CategoryInput {
  name: string;
  slug?: string;
  parentId?: string | null;
}

export interface ResolveDisputeInput {
  resolution: DisputeResolution;
  note: string;
  items?: { itemId: string; quantity: number }[];
  restock?: boolean;
}

export interface ExportArgs extends PeriodArgs {
  format: ExportFormat;
}

export interface ExportFile {
  filename: string;
  contentType: string;
  body: string;
}
