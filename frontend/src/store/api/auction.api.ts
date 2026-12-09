import { API_HEADER, API_TAG } from '@/constants/api';
import type { Auction, Bid, BidResult } from '@/types/auction';
import type { Order } from '@/types/order';
import { replaceAuction } from '@/utils/auction';
import { baseApi } from './base.api';

export interface PlaceBidArgs {
  productId: string;
  amount: number;
  idempotencyKey: string;
}

export interface AuctionCheckoutArgs {
  productId: string;
  idempotencyKey: string;
}

export const auctionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAuction: build.query<Auction, string>({
      query: (productId) => `/auctions/${productId}`,
      providesTags: (_result, _error, productId) => [
        { type: API_TAG.AUCTIONS, id: productId },
      ],
    }),
    getBids: build.query<Bid[], string>({
      query: (productId) => `/auctions/${productId}/bids`,
      providesTags: (_result, _error, productId) => [
        { type: API_TAG.AUCTIONS, id: `${productId}:bids` },
      ],
    }),
    placeBid: build.mutation<BidResult, PlaceBidArgs>({
      query: ({ productId, amount, idempotencyKey }) => ({
        url: `/auctions/${productId}/bids`,
        method: 'POST',
        body: { amount },
        headers: { [API_HEADER.IDEMPOTENCY_KEY]: idempotencyKey },
      }),
      onQueryStarted: async ({ productId }, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (!result) return;
        dispatch(
          auctionApi.util.updateQueryData('getAuction', productId, (draft) => {
            const next = replaceAuction(draft, result.data.auction);
            if (next) Object.assign(draft, next);
          }),
        );
      },
      invalidatesTags: (_result, error, { productId }) =>
        error ? [] : [{ type: API_TAG.AUCTIONS, id: `${productId}:bids` }],
    }),
    checkoutAuction: build.mutation<Order, AuctionCheckoutArgs>({
      query: ({ productId, idempotencyKey }) => ({
        url: `/auctions/${productId}/checkout`,
        method: 'POST',
        headers: { [API_HEADER.IDEMPOTENCY_KEY]: idempotencyKey },
      }),
      invalidatesTags: (_result, error, { productId }) =>
        error
          ? []
          : [{ type: API_TAG.AUCTIONS, id: productId }, API_TAG.ORDERS],
    }),
  }),
});

export const {
  useGetAuctionQuery,
  useGetBidsQuery,
  usePlaceBidMutation,
  useCheckoutAuctionMutation,
} = auctionApi;
