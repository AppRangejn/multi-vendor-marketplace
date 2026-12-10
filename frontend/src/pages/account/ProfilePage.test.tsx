import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { authResponse } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { ProfilePage } from './ProfilePage';

const unverified = () => {
  const state = authState(AUTH_STATUS.AUTHENTICATED);
  return {
    auth: {
      ...state.auth!,
      user: { ...state.auth!.user!, emailVerified: false },
    },
  };
};

describe('ProfilePage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renames the user and updates the session', async () => {
    mockServer(() => json(200, { ...authResponse().user, name: 'Олена' }));
    const { store } = renderWithProviders(<ProfilePage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    const user = userEvent.setup();
    const field = screen.getByLabelText('Ім’я');
    await user.clear(field);
    await user.type(field, '  Олена ');
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText('Збережено')).toBeInTheDocument();
    expect(store.getState().auth.user?.name).toBe('Олена');
  });

  it('hides the verification banner for a verified email', () => {
    renderWithProviders(<ProfilePage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    expect(screen.queryByText(/Email не підтверджено/)).not.toBeInTheDocument();
  });

  it('resends the verification email', async () => {
    const calls = mockServer(() => new Response(null, { status: 204 }));
    renderWithProviders(<ProfilePage />, { preloadedState: unverified() });
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Надіслати ще раз' }));
    expect(await screen.findByText(/Лист надіслано/)).toBeInTheDocument();
    expect(calls[0]?.url).toMatch(/\/auth\/verify-email\/resend$/);
  });

  it('refreshes the user when the email is already verified', async () => {
    mockServer((request) =>
      request.url.endsWith('/resend')
        ? json(409, {
            statusCode: 409,
            code: 'EMAIL_ALREADY_VERIFIED',
            message: 'verified',
          })
        : json(200, authResponse().user),
    );
    const { store } = renderWithProviders(<ProfilePage />, {
      preloadedState: unverified(),
    });
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Надіслати ще раз' }));
    await vi.waitFor(() =>
      expect(store.getState().auth.user?.emailVerified).toBe(true),
    );
    expect(screen.queryByText(/Email не підтверджено/)).not.toBeInTheDocument();
  });
});
