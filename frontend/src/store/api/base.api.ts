import { createApi } from '@reduxjs/toolkit/query/react';
import { API_TAG_TYPES } from '@/constants/api';
import { baseQueryWithReauth } from './base-query';

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: API_TAG_TYPES,
  endpoints: () => ({}),
});
