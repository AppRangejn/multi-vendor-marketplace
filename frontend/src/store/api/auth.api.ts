import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { API_PATH, API_TAG } from '@/constants/api';
import { ERROR_CODE } from '@/constants/messages';
import type { AuthResponse } from '@/types/auth';
import type { LoginValues, RegisterValues } from '@/types/auth-forms';
import { toApiError } from '@/utils/api-error';
import {
  AUTH_STATUS,
  type AuthState,
  sessionEnded,
  sessionStarted,
  userUpdated,
} from '../slices/auth.slice';
import { accountApi } from './account.api';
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
  if (!data) return;
  dispatch(sessionStarted(data));
  dispatch(baseApi.util.invalidateTags([API_TAG.AUCTIONS]));
};

type Dispatch = ThunkDispatch<unknown, unknown, UnknownAction>;

const refreshUser = async (dispatch: Dispatch, getState: () => unknown) => {
  const { auth } = getState() as { auth: AuthState };
  if (auth.status !== AUTH_STATUS.AUTHENTICATED) return;
  const user = await dispatch(
    accountApi.endpoints.getProfile.initiate(undefined, {
      subscribe: false,
      forceRefetch: true,
    }),
  )
    .unwrap()
    .catch(() => null);
  if (user) dispatch(userUpdated(user));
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
    verifyEmail: build.mutation<void, { token: string }>({
      query: (body) => ({
        url: API_PATH.AUTH_VERIFY_EMAIL,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, error) => (error ? [] : [API_TAG.ME]),
      onQueryStarted: async (_arg, { dispatch, getState, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (result) await refreshUser(dispatch, getState);
      },
    }),
    resendEmailVerification: build.mutation<void, void>({
      query: () => ({ url: API_PATH.AUTH_VERIFY_EMAIL_RESEND, method: 'POST' }),
      onQueryStarted: async (_arg, { dispatch, getState, queryFulfilled }) => {
        const failure = await queryFulfilled.then(
          () => null,
          (rejection: { error: unknown }) => rejection.error,
        );
        if (toApiError(failure)?.code === ERROR_CODE.EMAIL_ALREADY_VERIFIED) {
          await refreshUser(dispatch, getState);
        }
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
  useVerifyEmailMutation,
  useResendEmailVerificationMutation,
} = authApi;
