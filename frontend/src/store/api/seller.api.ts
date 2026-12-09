import { API_HEADER, API_TAG } from '@/constants/api';
import type { AuctionStatus } from '@/constants/auction';
import type { SellerOrderStatus } from '@/constants/orders';
import type { ProductStatus, SellerOrderAction } from '@/constants/seller';
import type { Paginated } from '@/types/api';
import type { Auction } from '@/types/auction';
import type { Dispute } from '@/types/order';
import type {
  CreateProductInput,
  LedgerEntry,
  PageArgs,
  Payout,
  RefundInput,
  SalesChart,
  SellerApplication,
  SellerBalance,
  SellerDashboard,
  SellerOrder,
  SellerProduct,
  UpdateProductInput,
} from '@/types/seller';
import { baseApi } from './base.api';

export const SELLER_AUCTIONS = {
  type: API_TAG.AUCTIONS,
  id: 'SELLER',
} as const;
export const SELLER_DASHBOARD_TAG = {
  type: API_TAG.ANALYTICS,
  id: 'SELLER_DASHBOARD',
} as const;
export const SELLER_PRODUCTS_LIST_TAG = {
  type: API_TAG.SELLER_PRODUCTS,
  id: 'LIST',
} as const;

export const sellerApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSellerApplication: build.query<SellerApplication, void>({
      query: () => '/sellers/application',
      providesTags: [API_TAG.SELLER_APPLICATION],
    }),
    applySeller: build.mutation<
      SellerApplication,
      { storeName: string; description?: string }
    >({
      query: (body) => ({ url: '/sellers/application', method: 'POST', body }),
      invalidatesTags: (_result, error) =>
        error ? [] : [API_TAG.SELLER_APPLICATION],
    }),

    getSellerDashboard: build.query<SellerDashboard, void>({
      query: () => '/seller/analytics/dashboard',
      providesTags: [API_TAG.ANALYTICS, SELLER_DASHBOARD_TAG],
    }),
    getSellerSalesChart: build.query<SalesChart, number>({
      query: (days) => ({
        url: '/seller/analytics/sales-chart',
        params: { days },
      }),
      providesTags: [API_TAG.ANALYTICS],
    }),

    getSellerProducts: build.query<
      Paginated<SellerProduct>,
      PageArgs & { status?: ProductStatus }
    >({
      query: (params) => ({ url: '/seller/products', params }),
      providesTags: [API_TAG.SELLER_PRODUCTS, SELLER_PRODUCTS_LIST_TAG],
    }),
    getSellerProduct: build.query<SellerProduct, string>({
      query: (id) => `/seller/products/${id}`,
      providesTags: (_result, _error, id) => [
        { type: API_TAG.SELLER_PRODUCTS, id },
      ],
    }),
    createProduct: build.mutation<SellerProduct, CreateProductInput>({
      query: (body) => ({ url: '/seller/products', method: 'POST', body }),
      invalidatesTags: (_result, error) =>
        error ? [] : [API_TAG.SELLER_PRODUCTS, SELLER_AUCTIONS],
    }),
    updateProduct: build.mutation<
      SellerProduct,
      { id: string; body: UpdateProductInput }
    >({
      query: ({ id, body }) => ({
        url: `/seller/products/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        API_TAG.SELLER_PRODUCTS,
        { type: API_TAG.SELLER_PRODUCTS, id },
        { type: API_TAG.PRODUCTS, id },
        SELLER_AUCTIONS,
      ],
    }),
    productAction: build.mutation<
      SellerProduct | void,
      { id: string; action: 'submit' | 'archive' | 'delete' }
    >({
      query: ({ id, action }) =>
        action === 'delete'
          ? { url: `/seller/products/${id}`, method: 'DELETE' }
          : { url: `/seller/products/${id}/${action}`, method: 'POST' },
      invalidatesTags: (_result, _error, { id }) => [
        API_TAG.SELLER_PRODUCTS,
        { type: API_TAG.SELLER_PRODUCTS, id },
        { type: API_TAG.PRODUCTS, id: 'LIST' },
        SELLER_AUCTIONS,
      ],
    }),

    getSellerAuctions: build.query<
      Paginated<Auction>,
      PageArgs & { status?: AuctionStatus }
    >({
      query: (params) => ({ url: '/seller/auctions', params }),
      providesTags: [SELLER_AUCTIONS],
    }),
    relistAuction: build.mutation<
      Auction,
      {
        productId: string;
        endsAt: string;
        startPrice?: number;
        bidStep?: number;
      }
    >({
      query: ({ productId, ...body }) => ({
        url: `/seller/auctions/${productId}/relist`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, error, { productId }) =>
        error
          ? []
          : [
              SELLER_AUCTIONS,
              { type: API_TAG.AUCTIONS, id: productId },
              API_TAG.ANALYTICS,
            ],
    }),

    getSellerOrders: build.query<
      Paginated<SellerOrder>,
      PageArgs & { status?: SellerOrderStatus }
    >({
      query: (params) => ({ url: '/seller/orders', params }),
      providesTags: [API_TAG.SELLER_ORDERS],
    }),
    getSellerOrder: build.query<SellerOrder, string>({
      query: (id) => `/seller/orders/${id}`,
      providesTags: [API_TAG.SELLER_ORDERS],
    }),
    sellerOrderAction: build.mutation<
      SellerOrder,
      { id: string; action: SellerOrderAction }
    >({
      query: ({ id, action }) => ({
        url: `/seller/orders/${id}/${action}`,
        method: 'POST',
      }),
      invalidatesTags: [
        API_TAG.SELLER_ORDERS,
        API_TAG.ANALYTICS,
        API_TAG.FINANCE,
      ],
    }),
    cancelSellerOrder: build.mutation<
      SellerOrder,
      { id: string; reason: string }
    >({
      query: ({ id, reason }) => ({
        url: `/seller/orders/${id}/cancel`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: [
        API_TAG.SELLER_ORDERS,
        API_TAG.ANALYTICS,
        API_TAG.FINANCE,
      ],
    }),
    refundSellerOrder: build.mutation<
      SellerOrder,
      { id: string; idempotencyKey: string; body: RefundInput }
    >({
      query: ({ id, idempotencyKey, body }) => ({
        url: `/seller/orders/${id}/refunds`,
        method: 'POST',
        body,
        headers: { [API_HEADER.IDEMPOTENCY_KEY]: idempotencyKey },
      }),
      invalidatesTags: [
        API_TAG.SELLER_ORDERS,
        API_TAG.ANALYTICS,
        API_TAG.FINANCE,
      ],
    }),

    getSellerDisputes: build.query<Paginated<Dispute>, PageArgs>({
      query: (params) => ({ url: '/seller/disputes', params }),
      providesTags: [API_TAG.DISPUTES],
    }),

    getSellerBalance: build.query<SellerBalance, void>({
      query: () => '/seller/finance/balance',
      providesTags: [API_TAG.FINANCE],
    }),
    getSellerLedger: build.query<Paginated<LedgerEntry>, PageArgs>({
      query: (params) => ({ url: '/seller/finance/ledger', params }),
      providesTags: [API_TAG.FINANCE],
    }),
    getSellerPayouts: build.query<Paginated<Payout>, PageArgs>({
      query: (params) => ({ url: '/seller/finance/payouts', params }),
      providesTags: [API_TAG.FINANCE],
    }),
  }),
});

export const {
  useGetSellerApplicationQuery,
  useApplySellerMutation,
  useGetSellerDashboardQuery,
  useGetSellerSalesChartQuery,
  useGetSellerProductsQuery,
  useGetSellerProductQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useProductActionMutation,
  useGetSellerAuctionsQuery,
  useRelistAuctionMutation,
  useGetSellerOrdersQuery,
  useGetSellerOrderQuery,
  useSellerOrderActionMutation,
  useCancelSellerOrderMutation,
  useRefundSellerOrderMutation,
  useGetSellerDisputesQuery,
  useGetSellerBalanceQuery,
  useGetSellerLedgerQuery,
  useGetSellerPayoutsQuery,
} = sellerApi;
