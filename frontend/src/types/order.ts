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

export interface Order {
  id: string;
  status: string;
  totalAmount: number;
  refundedAmount: number;
  currency: string;
  hasCancellations: boolean;
  createdAt: string;
  updatedAt: string;
}
