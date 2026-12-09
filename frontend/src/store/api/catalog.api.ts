import { API_TAG } from '@/constants/api';
import type { Paginated } from '@/types/api';
import type {
  CatalogPage,
  CatalogQuery,
  CategoryNode,
  Product,
  Review,
} from '@/types/catalog';
import { baseApi } from './base.api';

export interface ReviewsArgs {
  productId: string;
  limit: number;
  offset: number;
}

export const catalogApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCatalog: build.query<CatalogPage, CatalogQuery>({
      query: (params) => ({ url: '/products', params }),
      providesTags: (result) => [
        { type: API_TAG.PRODUCTS, id: 'LIST' },
        ...(result?.items ?? []).map(({ id }) => ({
          type: API_TAG.PRODUCTS,
          id,
        })),
      ],
    }),
    getProduct: build.query<Product, string>({
      query: (id) => `/products/${id}`,
      providesTags: (_result, _error, id) => [{ type: API_TAG.PRODUCTS, id }],
    }),
    getSimilarProducts: build.query<Product[], string>({
      query: (id) => `/products/${id}/similar`,
      providesTags: [{ type: API_TAG.PRODUCTS, id: 'SIMILAR' }],
    }),
    getCategories: build.query<CategoryNode[], void>({
      query: () => '/categories',
      providesTags: [API_TAG.CATEGORIES],
    }),
    getReviews: build.query<Paginated<Review>, ReviewsArgs>({
      query: ({ productId, limit, offset }) => ({
        url: `/products/${productId}/reviews`,
        params: { limit, offset },
      }),
      providesTags: (_result, _error, { productId }) => [
        { type: API_TAG.REVIEWS, id: productId },
      ],
    }),
  }),
});

export const {
  useGetCatalogQuery,
  useGetProductQuery,
  useGetSimilarProductsQuery,
  useGetCategoriesQuery,
  useGetReviewsQuery,
} = catalogApi;
