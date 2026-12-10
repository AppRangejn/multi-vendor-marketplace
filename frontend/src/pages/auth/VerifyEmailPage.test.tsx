import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { authResponse } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { VerifyEmailPage } from './VerifyEmailPage';

const unverified = () => {
  const state = authState(AUTH_STATUS.AUTHENTICATED);
  return {
    auth: {
      ...state.auth!,
      user: { ...state.auth!.user!, emailVerified: false },
    },
  };
};

describe('VerifyEmailPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('verifies the token once and refreshes the signed-in user', async () => {
    const calls = mockServer((request) =>
      request.url.endsWith('/auth/verify-email')
        ? new Response(null, { status: 204 })
        : json(200, authResponse().user),
    );
    const { store } = renderWithProviders(<VerifyEmailPage />, {
      route: '/verify-email?token=abc',
      preloadedState: unverified(),
    });
    expect(await screen.findByText('Email підтверджено.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Перейти до профілю' }),
    ).toBeInTheDocument();
    const verifyCalls = calls.filter((call) =>
      call.url.endsWith('/auth/verify-email'),
    );
    expect(verifyCalls).toHaveLength(1);
    expect(await verifyCalls[0]!.json()).toEqual({ token: 'abc' });
    await vi.waitFor(() =>
      expect(store.getState().auth.user?.emailVerified).toBe(true),
    );
  });

  it('offers login to a guest after verification', async () => {
    mockServer(() => new Response(null, { status: 204 }));
    renderWithProviders(<VerifyEmailPage />, {
      route: '/verify-email?token=abc',
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(
      await screen.findByRole('link', { name: 'Увійти' }),
    ).toBeInTheDocument();
  });

  it('explains a rejected token', async () => {
    mockServer(() =>
      json(422, {
        statusCode: 422,
        code: 'EMAIL_VERIFICATION_TOKEN_INVALID',
        message: 'invalid',
      }),
    );
    renderWithProviders(<VerifyEmailPage />, {
      route: '/verify-email?token=used',
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.EMAIL_VERIFICATION_TOKEN_INVALID,
    );
  });

  it('rejects a link without a token without calling the API', () => {
    const calls = mockServer(() => json(500, {}));
    renderWithProviders(<VerifyEmailPage />, {
      route: '/verify-email',
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.EMAIL_VERIFICATION_TOKEN_INVALID,
    );
    expect(calls).toHaveLength(0);
  });
});
