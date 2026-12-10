import type {
  DisputeResolution,
  DisputeStatus,
  OrderStatus,
  SellerOrderStatus,
} from '@/constants/orders';

export interface OrderItem {
  id: string;
  productId: string;
  title: string;
  unitPrice: number;
  quantity: number;
  refundedQuantity: number;
  lineTotal: number;
  isAuctionWin: boolean;
}

export interface CustomerSellerOrder {
  id: string;
  status: SellerOrderStatus;
  subtotal: number;
  refundedAmount: number;
  cancelReason: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  autoCompleteAt: string | null;
  items: OrderItem[];
  seller: { id: string; storeName: string };
}

export interface Order {
  id: string;
  status: OrderStatus;
  totalAmount: number;
  refundedAmount: number;
  currency: string;
  hasCancellations: boolean;
  createdAt: string;
  updatedAt: string;
  sellerOrders?: CustomerSellerOrder[];
}

export interface Dispute {
  id: string;
  sellerOrderId: string;
  orderId: string;
  sellerId: string;
  customerId: string;
  status: DisputeStatus;
  reason: string;
  resolution: DisputeResolution | null;
  refundAmount: number | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderListArgs {
  limit: number;
  offset: number;
  status?: OrderStatus;
}

export interface DisputeListArgs {
  limit: number;
  offset: number;
  status?: DisputeStatus;
}
