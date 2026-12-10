import { API_TAG } from '@/constants/api';
import type { Paginated } from '@/types/api';
import type { AuthResponse, User } from '@/types/auth';
import type { Review } from '@/types/catalog';
import type {
  Dispute,
  DisputeListArgs,
  Order,
  OrderListArgs,
} from '@/types/order';
import { sessionStarted, userUpdated } from '../slices/auth.slice';
import { baseApi } from './base.api';

export interface CreateReviewArgs {
  productId: string;
  rating: number;
  text?: string;
}

export interface ChangePasswordArgs {
  currentPassword?: string;
  newPassword: string;
}

export interface ConfirmReceiptArgs {
  orderId: string;
  sellerOrderId: string;
}

export interface OpenDisputeArgs {
  sellerOrderId: string;
  reason: string;
}

export const accountApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getOrders: build.query<Paginated<Order>, OrderListArgs>({
      query: (params) => ({ url: '/orders', params }),
      providesTags: (result) => [
        { type: API_TAG.ORDERS, id: 'LIST' },
        ...(result?.items ?? []).map(({ id }) => ({
          type: API_TAG.ORDERS,
          id,
        })),
      ],
    }),
    getOrder: build.query<Order, string>({
      query: (id) => `/orders/${id}`,
      providesTags: (_result, _error, id) => [{ type: API_TAG.ORDERS, id }],
    }),
    confirmReceipt: build.mutation<Order, ConfirmReceiptArgs>({
      query: ({ orderId, sellerOrderId }) => ({
        url: `/orders/${orderId}/seller-orders/${sellerOrderId}/confirm-receipt`,
        method: 'POST',
      }),
      onQueryStarted: async ({ orderId }, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (!result) return;
        dispatch(
          accountApi.util.upsertQueryData('getOrder', orderId, result.data),
        );
      },
      invalidatesTags: (_result, error) =>
        error ? [] : [{ type: API_TAG.ORDERS, id: 'LIST' }],
    }),
    getDisputes: build.query<Paginated<Dispute>, DisputeListArgs>({
      query: (params) => ({ url: '/disputes', params }),
      providesTags: [API_TAG.DISPUTES],
    }),
    openDispute: build.mutation<Dispute, OpenDisputeArgs>({
      query: (body) => ({ url: '/disputes', method: 'POST', body }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.DISPUTES]),
    }),
    createReview: build.mutation<Review, CreateReviewArgs>({
      query: ({ productId, ...body }) => ({
        url: `/products/${productId}/reviews`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, error, { productId }) =>
        error
          ? []
          : [
              { type: API_TAG.REVIEWS, id: productId },
              { type: API_TAG.PRODUCTS, id: productId },
            ],
    }),
    getProfile: build.query<User, void>({
      query: () => '/users/me',
      providesTags: [API_TAG.ME],
    }),
    updateProfile: build.mutation<User, { name: string }>({
      query: (body) => ({ url: '/users/me', method: 'PATCH', body }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.ME]),
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(userUpdated(result.data));
      },
    }),
    changePassword: build.mutation<AuthResponse, ChangePasswordArgs>({
      query: (body) => ({
        url: '/users/me/password',
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.ME]),
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(sessionStarted(result.data));
      },
    }),
  }),
});

export const {
  useGetOrdersQuery,
  useGetOrderQuery,
  useConfirmReceiptMutation,
  useGetDisputesQuery,
  useOpenDisputeMutation,
  useCreateReviewMutation,
  useGetProfileQuery,
  useUpdateProfileMutation,
  useChangePasswordMutation,
} = accountApi;
