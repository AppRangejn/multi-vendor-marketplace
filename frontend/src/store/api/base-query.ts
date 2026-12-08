import {
  type BaseQueryFn,
  type FetchArgs,
  fetchBaseQuery,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import { API_BASE_URL, API_HEADER, API_PATH } from '@/constants/api';
import type { AuthResponse } from '@/types/auth';
import {
  type AuthState,
  sessionEnded,
  sessionStarted,
} from '../slices/auth.slice';

const HTTP_UNAUTHORIZED = 401;

const rawBaseQuery = fetchBaseQuery({
  baseUrl: new URL(API_BASE_URL, window.location.origin).toString(),
  credentials: 'include',
  prepareHeaders: (headers, { getState }) => {
    const { accessToken } = (getState() as { auth: AuthState }).auth;
    if (accessToken && !headers.has(API_HEADER.AUTHORIZATION)) {
      headers.set(API_HEADER.AUTHORIZATION, `Bearer ${accessToken}`);
    }
    return headers;
  },
});

const isRefreshRequest = (args: string | FetchArgs) =>
  (typeof args === 'string' ? args : args.url) === API_PATH.AUTH_REFRESH;

let refreshing: Promise<boolean> | null = null;

export const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  if (refreshing) await refreshing;
  let result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status !== HTTP_UNAUTHORIZED || isRefreshRequest(args)) {
    return result;
  }

  refreshing ??= (async () => {
    const refreshed = await rawBaseQuery(
      { url: API_PATH.AUTH_REFRESH, method: 'POST' },
      api,
      extraOptions,
    );
    if (refreshed.data) {
      api.dispatch(sessionStarted(refreshed.data as AuthResponse));
      return true;
    }
    api.dispatch(sessionEnded());
    return false;
  })().finally(() => {
    refreshing = null;
  });

  if (await refreshing) result = await rawBaseQuery(args, api, extraOptions);
  return result;
};
