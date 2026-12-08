import { describe, expect, it } from 'vitest';
import { createAppStore } from '@/store';
import { authResponse } from '@/test/fixtures';
import {
  AUTH_STATUS,
  selectAuthStatus,
  selectCurrentUser,
  sessionEnded,
  sessionStarted,
} from './auth.slice';

describe('auth slice', () => {
  it('starts unknown, then tracks the session lifecycle', () => {
    const store = createAppStore();
    expect(selectAuthStatus(store.getState())).toBe(AUTH_STATUS.UNKNOWN);

    store.dispatch(sessionStarted(authResponse()));
    expect(selectAuthStatus(store.getState())).toBe(AUTH_STATUS.AUTHENTICATED);
    expect(selectCurrentUser(store.getState())?.email).toBe(
      'buyer@example.test',
    );

    store.dispatch(sessionEnded());
    expect(store.getState().auth).toEqual({
      accessToken: null,
      user: null,
      status: AUTH_STATUS.ANONYMOUS,
    });
  });
});
