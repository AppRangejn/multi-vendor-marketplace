import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router';
import { ERROR_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { renderWithProviders } from '@/test/render';
import { authState } from '@/test/session';
import { rememberReturnTo } from '@/utils/return-to';
import { OAuthCallbackPage } from './OAuthCallbackPage';

const tree = (
  <Routes>
    <Route path="/auth/callback" element={<OAuthCallbackPage />} />
    <Route path="/seller" element={<p>seller</p>} />
  </Routes>
);

describe('OAuthCallbackPage', () => {
  afterEach(() => sessionStorage.clear());

  it('returns to the remembered page once the session is restored', async () => {
    rememberReturnTo('/seller');
    renderWithProviders(tree, {
      route: '/auth/callback',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    expect(await screen.findByText('seller')).toBeInTheDocument();
    expect(sessionStorage.length).toBe(0);
  });

  it('shows the provider error from the redirect', () => {
    renderWithProviders(tree, {
      route: '/auth/callback?error=OAUTH_EMAIL_NOT_VERIFIED',
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.OAUTH_EMAIL_NOT_VERIFIED,
    );
  });

  it('reports a failure when no session was created', () => {
    renderWithProviders(tree, {
      route: '/auth/callback',
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.OAUTH_FAILED,
    );
  });
});
