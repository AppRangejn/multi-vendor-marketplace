import type { FetchBaseQueryMeta } from '@reduxjs/toolkit/query/react';
import { API_TAG } from '@/constants/api';
import type { DisputeStatus } from '@/constants/orders';
import type {
  ProductStatus,
  SellerApplicationStatus,
} from '@/constants/seller';
import {
  ANALYTICS_TOP_LIMIT,
  EXPORT_FALLBACK_FILENAME,
} from '@/constants/admin';
import type {
  AdminOrder,
  AdminSellerApplication,
  CategoryInput,
  ExportArgs,
  ExportFile,
  PeriodArgs,
  PlatformSummary,
  ResolveDisputeInput,
  SellerRanking,
  TopProducts,
  TopSellers,
} from '@/types/admin';
import type { Paginated } from '@/types/api';
import type { ProductCategory } from '@/types/catalog';
import type { Dispute } from '@/types/order';
import type { PageArgs, SalesChart, SellerProduct } from '@/types/seller';
import { baseApi } from './base.api';

const FILENAME_PATTERN = /filename="?([^";]+)"?/;

const filenameOf = (header: string | null, format: string) =>
  header?.match(FILENAME_PATTERN)?.[1] ??
  `${EXPORT_FALLBACK_FILENAME}.${format}`;

export const adminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSellerApplications: build.query<
      Paginated<AdminSellerApplication>,
      PageArgs & { status?: SellerApplicationStatus }
    >({
      query: (params) => ({ url: '/admin/sellers/applications', params }),
      providesTags: [API_TAG.SELLER_APPLICATIONS],
    }),
    approveSeller: build.mutation<AdminSellerApplication, string>({
      query: (userId) => ({
        url: `/admin/sellers/applications/${userId}/approve`,
        method: 'POST',
      }),
      invalidatesTags: [API_TAG.SELLER_APPLICATIONS, API_TAG.ANALYTICS],
    }),
    rejectSeller: build.mutation<
      AdminSellerApplication,
      { userId: string; reason: string }
    >({
      query: ({ userId, reason }) => ({
        url: `/admin/sellers/applications/${userId}/reject`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: [API_TAG.SELLER_APPLICATIONS],
    }),

    getModerationProducts: build.query<
      Paginated<SellerProduct>,
      PageArgs & { status?: ProductStatus }
    >({
      query: (params) => ({ url: '/admin/products', params }),
      providesTags: [API_TAG.MODERATION],
    }),
    approveProduct: build.mutation<SellerProduct, string>({
      query: (id) => ({ url: `/admin/products/${id}/approve`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [
        API_TAG.MODERATION,
        { type: API_TAG.PRODUCTS, id },
      ],
    }),
    rejectProduct: build.mutation<SellerProduct, { id: string; note: string }>({
      query: ({ id, note }) => ({
        url: `/admin/products/${id}/reject`,
        method: 'POST',
        body: { note },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        API_TAG.MODERATION,
        { type: API_TAG.PRODUCTS, id },
      ],
    }),

    createCategory: build.mutation<ProductCategory, CategoryInput>({
      query: (body) => ({ url: '/admin/categories', method: 'POST', body }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.CATEGORIES]),
    }),
    updateCategory: build.mutation<
      ProductCategory,
      { id: string; body: CategoryInput }
    >({
      query: ({ id, body }) => ({
        url: `/admin/categories/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.CATEGORIES]),
    }),
    deleteCategory: build.mutation<void, string>({
      query: (id) => ({ url: `/admin/categories/${id}`, method: 'DELETE' }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.CATEGORIES]),
    }),

    getAdminDisputes: build.query<
      Paginated<Dispute>,
      PageArgs & { status?: DisputeStatus }
    >({
      query: (params) => ({ url: '/admin/disputes', params }),
      providesTags: [API_TAG.DISPUTES],
    }),
    getAdminDispute: build.query<Dispute, string>({
      query: (id) => `/admin/disputes/${id}`,
      providesTags: [API_TAG.DISPUTES],
    }),
    reviewDispute: build.mutation<Dispute, string>({
      query: (id) => ({ url: `/admin/disputes/${id}/review`, method: 'POST' }),
      invalidatesTags: [API_TAG.DISPUTES],
    }),
    resolveDispute: build.mutation<
      Dispute,
      { id: string; body: ResolveDisputeInput }
    >({
      query: ({ id, body }) => ({
        url: `/admin/disputes/${id}/resolve`,
        method: 'POST',
        body,
      }),
      invalidatesTags: [
        API_TAG.DISPUTES,
        API_TAG.ORDERS,
        API_TAG.ANALYTICS,
        API_TAG.PRODUCTS,
      ],
    }),
    getAdminOrder: build.query<AdminOrder, string>({
      query: (id) => `/admin/orders/${id}`,
      providesTags: (_result, _error, id) => [{ type: API_TAG.ORDERS, id }],
    }),

    getPlatformSummary: build.query<PlatformSummary, PeriodArgs>({
      query: (params) => ({ url: '/admin/analytics/summary', params }),
      providesTags: [API_TAG.ANALYTICS],
    }),
    getPlatformSalesChart: build.query<SalesChart, number>({
      query: (days) => ({
        url: '/admin/analytics/sales-chart',
        params: { days },
      }),
      providesTags: [API_TAG.ANALYTICS],
    }),
    getTopProducts: build.query<TopProducts, PeriodArgs>({
      query: (params) => ({
        url: '/admin/analytics/top-products',
        params: { ...params, limit: ANALYTICS_TOP_LIMIT },
      }),
      providesTags: [API_TAG.ANALYTICS],
    }),
    getTopSellers: build.query<TopSellers, PeriodArgs>({
      query: (params) => ({
        url: '/admin/analytics/top-sellers',
        params: { ...params, limit: ANALYTICS_TOP_LIMIT },
      }),
      providesTags: [API_TAG.ANALYTICS],
    }),
    getSellerRanking: build.query<SellerRanking, PeriodArgs & PageArgs>({
      query: (params) => ({ url: '/admin/analytics/sellers', params }),
      providesTags: [API_TAG.ANALYTICS],
    }),
    exportReport: build.mutation<ExportFile, ExportArgs>({
      query: (params) => ({
        url: '/admin/analytics/export',
        params,
        responseHandler: 'text',
      }),
      transformResponse: (body: string, rawMeta, { format }) => {
        const headers = (rawMeta as FetchBaseQueryMeta | undefined)?.response
          ?.headers;
        return {
          body,
          filename: filenameOf(
            headers?.get('content-disposition') ?? null,
            format,
          ),
          contentType: headers?.get('content-type') ?? 'text/plain',
        };
      },
    }),
  }),
});

export const {
  useGetSellerApplicationsQuery,
  useApproveSellerMutation,
  useRejectSellerMutation,
  useGetModerationProductsQuery,
  useApproveProductMutation,
  useRejectProductMutation,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useGetAdminDisputesQuery,
  useGetAdminDisputeQuery,
  useReviewDisputeMutation,
  useResolveDisputeMutation,
  useGetAdminOrderQuery,
  useGetPlatformSummaryQuery,
  useGetPlatformSalesChartQuery,
  useGetTopProductsQuery,
  useGetTopSellersQuery,
  useGetSellerRankingQuery,
  useExportReportMutation,
} = adminApi;
