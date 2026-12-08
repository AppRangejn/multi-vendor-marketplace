import {
  type BaseQueryApi,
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

type ExtraOptions = Parameters<ReturnType<typeof fetchBaseQuery>>[2];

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

let refreshing: Promise<AuthResponse | null> | null = null;

export const refreshSession = (
  api: BaseQueryApi,
  extraOptions: ExtraOptions = {},
): Promise<AuthResponse | null> => {
  refreshing ??= (async () => {
    const result = await rawBaseQuery(
      { url: API_PATH.AUTH_REFRESH, method: 'POST' },
      api,
      extraOptions,
    );
    if (result.data) {
      const session = result.data as AuthResponse;
      api.dispatch(sessionStarted(session));
      return session;
    }
    api.dispatch(sessionEnded());
    return null;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
};

export const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  if (refreshing) await refreshing;
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status !== HTTP_UNAUTHORIZED || isRefreshRequest(args)) {
    return result;
  }
  return (await refreshSession(api, extraOptions))
    ? rawBaseQuery(args, api, extraOptions)
    : result;
};
