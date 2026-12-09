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
import { RegisterPage } from './RegisterPage';

const renderRegister = () =>
  renderWithProviders(
    <Routes>
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/" element={<p>home</p>} />
    </Routes>,
    { route: '/register', preloadedState: authState(AUTH_STATUS.ANONYMOUS) },
  );

const fill = async (confirmPassword = 'Password123!') => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Ім’я'), '  Олена  ');
  await user.type(screen.getByLabelText('Email'), ' olena@example.test ');
  await user.type(screen.getByLabelText('Пароль'), 'Password123!');
  await user.type(screen.getByLabelText('Повторіть пароль'), confirmPassword);
  await user.click(screen.getByRole('button', { name: 'Створити акаунт' }));
};

describe('RegisterPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('checks that the passwords match before calling the API', async () => {
    const calls = mockServer(() => json(201, authResponse()));
    renderRegister();
    await fill('Password124!');
    expect(
      await screen.findByText(VALIDATION_MESSAGES.PASSWORDS_MISMATCH),
    ).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('creates the account without the confirmation and signs in', async () => {
    const calls = mockServer(() => json(201, authResponse('new-user')));
    const { store } = renderRegister();
    await fill();
    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(store.getState().auth.accessToken).toBe('new-user');
    expect(await calls[0].json()).toEqual({
      name: 'Олена',
      email: 'olena@example.test',
      password: 'Password123!',
    });
  });

  it('explains that the email is already taken', async () => {
    mockServer(() =>
      json(409, {
        statusCode: 409,
        code: 'EMAIL_TAKEN',
        message: 'Email already registered',
      }),
    );
    renderRegister();
    await fill();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.EMAIL_TAKEN!,
    );
  });
});
