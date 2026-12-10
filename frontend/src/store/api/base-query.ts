import {
  type BaseQueryApi,
  type BaseQueryFn,
  type FetchArgs,
  fetchBaseQuery,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import {
  API_BASE_URL,
  API_HEADER,
  API_PATH,
  AUTH_REFRESH_LOCK,
} from '@/constants/api';
import type { AuthResponse } from '@/types/auth';
import { withCrossTabLock } from '@/utils/cross-tab-lock';
import {
  AUTH_STATUS,
  type AuthState,
  sessionEnded,
  sessionStarted,
} from '../slices/auth.slice';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

const SESSION_REJECTED = new Set<unknown>([HTTP_UNAUTHORIZED, HTTP_FORBIDDEN]);
const WITHOUT_REAUTH = new Set<string>([
  API_PATH.AUTH_LOGIN,
  API_PATH.AUTH_REGISTER,
  API_PATH.AUTH_REFRESH,
]);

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

const skipsReauth = (args: string | FetchArgs) =>
  WITHOUT_REAUTH.has(typeof args === 'string' ? args : args.url);

let refreshing: Promise<AuthResponse | null> | null = null;

export const refreshSession = (
  api: BaseQueryApi,
  extraOptions: ExtraOptions = {},
): Promise<AuthResponse | null> => {
  refreshing ??= (async () => {
    const result = await withCrossTabLock(AUTH_REFRESH_LOCK, async () =>
      rawBaseQuery(
        { url: API_PATH.AUTH_REFRESH, method: 'POST' },
        api,
        extraOptions,
      ),
    );
    if (result.data) {
      const session = result.data as AuthResponse;
      api.dispatch(sessionStarted(session));
      return session;
    }
    const { auth } = api.getState() as { auth: AuthState };
    if (
      SESSION_REJECTED.has(result.error?.status) ||
      auth.status === AUTH_STATUS.UNKNOWN
    ) {
      api.dispatch(sessionEnded());
    }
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
  if (result.error?.status !== HTTP_UNAUTHORIZED || skipsReauth(args)) {
    return result;
  }
  if (await refreshSession(api, extraOptions)) {
    return rawBaseQuery(args, api, extraOptions);
  }
  const { auth } = api.getState() as { auth: AuthState };
  return auth.accessToken ? result : rawBaseQuery(args, api, extraOptions);
};
