import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthResponse, User } from '@/types/auth';

export const AUTH_STATUS = {
  UNKNOWN: 'unknown',
  AUTHENTICATED: 'authenticated',
  ANONYMOUS: 'anonymous',
} as const;

export type AuthStatus = (typeof AUTH_STATUS)[keyof typeof AUTH_STATUS];

export interface AuthState {
  accessToken: string | null;
  user: User | null;
  status: AuthStatus;
}

const initialState: AuthState = {
  accessToken: null,
  user: null,
  status: AUTH_STATUS.UNKNOWN,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionStarted(state, action: PayloadAction<AuthResponse>) {
      state.accessToken = action.payload.accessToken;
      state.user = action.payload.user;
      state.status = AUTH_STATUS.AUTHENTICATED;
    },
    userUpdated(state, action: PayloadAction<User>) {
      if (state.user?.id === action.payload.id) state.user = action.payload;
    },
    sessionEnded(state) {
      state.accessToken = null;
      state.user = null;
      state.status = AUTH_STATUS.ANONYMOUS;
    },
  },
  selectors: {
    selectAccessToken: (state) => state.accessToken,
    selectCurrentUser: (state) => state.user,
    selectAuthStatus: (state) => state.status,
  },
});

export const { sessionStarted, sessionEnded, userUpdated } = authSlice.actions;
export const { selectAccessToken, selectCurrentUser, selectAuthStatus } =
  authSlice.selectors;
export default authSlice;
