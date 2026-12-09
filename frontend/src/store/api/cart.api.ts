import { API_HEADER, API_TAG } from '@/constants/api';
import type { Cart, CartLinePreview } from '@/types/cart';
import type { Order } from '@/types/order';
import { emptyCart, removeLine, setLineQuantity } from '@/utils/cart';
import { baseApi } from './base.api';
import { cartWrites } from './cart-writes';

export interface SetCartItemArgs {
  productId: string;
  quantity: number;
  preview?: CartLinePreview;
}

export interface CheckoutArgs {
  expectedTotal: number;
  idempotencyKey: string;
}

type CartPatch = (cart: Cart) => void;

const optimistic =
  <Arg>(patch: (arg: Arg) => CartPatch) =>
  async (
    arg: Arg,
    {
      dispatch,
      queryFulfilled,
    }: {
      dispatch: (action: unknown) => unknown;
      queryFulfilled: Promise<{ data: Cart | void }>;
    },
  ) => {
    cartWrites.started();
    const undo = dispatch(
      cartApi.util.updateQueryData('getCart', undefined, patch(arg)),
    ) as { undo: () => void };
    try {
      const { data } = await queryFulfilled;
      if (cartWrites.settled() === 0) {
        dispatch(
          cartApi.util.upsertQueryData(
            'getCart',
            undefined,
            data ?? emptyCart(),
          ),
        );
      }
    } catch (rejection) {
      undo.undo();
      const pending = cartWrites.settled(
        (rejection as { error?: unknown }).error ?? rejection,
      );
      if (pending === 0) dispatch(cartApi.util.invalidateTags([API_TAG.CART]));
    }
  };

export const cartApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCart: build.query<Cart, void>({
      query: () => '/cart',
      providesTags: [API_TAG.CART],
    }),
    setCartItem: build.mutation<Cart, SetCartItemArgs>({
      query: ({ productId, quantity }) => ({
        url: `/cart/items/${productId}`,
        method: 'PUT',
        body: { quantity },
      }),
      onQueryStarted: optimistic<SetCartItemArgs>(
        ({ productId, quantity, preview }) =>
          (cart) =>
            setLineQuantity(cart, productId, quantity, preview),
      ),
    }),
    removeCartItem: build.mutation<Cart, string>({
      query: (productId) => ({
        url: `/cart/items/${productId}`,
        method: 'DELETE',
      }),
      onQueryStarted: optimistic<string>(
        (productId) => (cart) => removeLine(cart, productId),
      ),
    }),
    clearCart: build.mutation<void, void>({
      query: () => ({ url: '/cart', method: 'DELETE' }),
      onQueryStarted: optimistic<void>(
        () => (cart) => Object.assign(cart, emptyCart()),
      ),
    }),
    checkout: build.mutation<Order, CheckoutArgs>({
      query: ({ expectedTotal, idempotencyKey }) => ({
        url: '/checkout',
        method: 'POST',
        body: { expectedTotal },
        headers: { [API_HEADER.IDEMPOTENCY_KEY]: idempotencyKey },
      }),
      invalidatesTags: (_result, error) =>
        error
          ? [API_TAG.CART]
          : [API_TAG.CART, API_TAG.ORDERS, API_TAG.PRODUCTS],
    }),
  }),
});

export const {
  useGetCartQuery,
  useSetCartItemMutation,
  useRemoveCartItemMutation,
  useClearCartMutation,
  useCheckoutMutation,
} = cartApi;
