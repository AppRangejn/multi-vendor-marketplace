import { API_PATH } from '@/constants/api';
import type { AuthResponse } from '@/types/auth';
import type { LoginValues, RegisterValues } from '@/types/auth-forms';
import { sessionEnded, sessionStarted } from '../slices/auth.slice';
import { baseApi } from './base.api';
import { refreshSession } from './base-query';

const HTTP_UNAUTHORIZED = 401;

const startSessionOnSuccess = async (
  _arg: unknown,
  {
    dispatch,
    queryFulfilled,
  }: {
    dispatch: (action: unknown) => unknown;
    queryFulfilled: Promise<{ data: AuthResponse }>;
  },
) => {
  const { data } = await queryFulfilled.catch(() => ({ data: null }));
  if (data) dispatch(sessionStarted(data));
};

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation<AuthResponse, LoginValues>({
      query: (body) => ({ url: API_PATH.AUTH_LOGIN, method: 'POST', body }),
      onQueryStarted: startSessionOnSuccess,
    }),
    register: build.mutation<
      AuthResponse,
      Omit<RegisterValues, 'confirmPassword'>
    >({
      query: (body) => ({ url: API_PATH.AUTH_REGISTER, method: 'POST', body }),
      onQueryStarted: startSessionOnSuccess,
    }),
    restoreSession: build.mutation<AuthResponse, void>({
      queryFn: async (_arg, api, extraOptions) => {
        const session = await refreshSession(api, extraOptions);
        return session
          ? { data: session }
          : { error: { status: HTTP_UNAUTHORIZED, data: null } };
      },
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: API_PATH.AUTH_LOGOUT, method: 'POST' }),
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        await queryFulfilled.catch(() => undefined);
        dispatch(sessionEnded());
        dispatch(baseApi.util.resetApiState());
      },
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useRestoreSessionMutation,
  useLogoutMutation,
} = authApi;
