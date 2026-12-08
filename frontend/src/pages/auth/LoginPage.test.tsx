import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { ERROR_MESSAGES, VALIDATION_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { authResponse } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { LoginPage } from './LoginPage';

const renderLogin = () =>
  renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<p>home</p>} />
    </Routes>,
    { route: '/login', preloadedState: authState(AUTH_STATUS.ANONYMOUS) },
  );

const fill = async () => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), ' buyer@example.test ');
  await user.type(screen.getByLabelText('Пароль'), 'Password123!');
  await user.click(screen.getByRole('button', { name: 'Увійти' }));
};

describe('LoginPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates before calling the API', async () => {
    const calls = mockServer(() => json(200, {}));
    renderLogin();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Увійти' }));
    expect(
      await screen.findAllByText(VALIDATION_MESSAGES.REQUIRED),
    ).toHaveLength(2);
    expect(calls).toHaveLength(0);
  });

  it('starts a session and redirects on success', async () => {
    const calls = mockServer(() => json(200, authResponse('fresh')));
    const { store } = renderLogin();
    await fill();
    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(store.getState().auth.accessToken).toBe('fresh');
    expect(await calls[0].json()).toEqual({
      email: 'buyer@example.test',
      password: 'Password123!',
    });
  });

  it('shows the backend error', async () => {
    mockServer(() =>
      json(401, { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'x' }),
    );
    renderLogin();
    await fill();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.INVALID_CREDENTIALS,
    );
  });
});
