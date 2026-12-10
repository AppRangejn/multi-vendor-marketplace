import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_MESSAGES, VALIDATION_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { authResponse } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { PasswordForm } from './PasswordForm';

const render = (hasPassword: boolean) =>
  renderWithProviders(<PasswordForm hasPassword={hasPassword} />, {
    preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
  });

const fillNew = async (
  user: ReturnType<typeof userEvent.setup>,
  password = 'NewPassword1!',
) => {
  await user.type(screen.getByLabelText('Новий пароль'), password);
  await user.type(screen.getByLabelText('Повторіть новий пароль'), password);
};

describe('PasswordForm', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('changes the password with the current one and adopts the new session', async () => {
    const calls = mockServer(() =>
      json(200, { ...authResponse('access-2'), accessToken: 'access-2' }),
    );
    const { store } = render(true);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Поточний пароль'), 'Password123!');
    await fillNew(user);
    await user.click(screen.getByRole('button', { name: 'Змінити пароль' }));
    expect(await screen.findByText(/Пароль змінено/)).toBeInTheDocument();
    expect(calls[0]?.url).toMatch(/\/users\/me\/password$/);
    expect(await calls[0]!.json()).toEqual({
      currentPassword: 'Password123!',
      newPassword: 'NewPassword1!',
    });
    expect(store.getState().auth.accessToken).toBe('access-2');
    expect(screen.getByLabelText('Новий пароль')).toHaveValue('');
  });

  it('sets a first password without asking for the current one', async () => {
    const calls = mockServer(() => json(200, authResponse()));
    render(false);
    expect(screen.queryByLabelText('Поточний пароль')).not.toBeInTheDocument();
    const user = userEvent.setup();
    await fillNew(user);
    await user.click(screen.getByRole('button', { name: 'Встановити пароль' }));
    expect(await screen.findByText(/Пароль встановлено/)).toBeInTheDocument();
    expect(await calls[0]!.json()).toEqual({ newPassword: 'NewPassword1!' });
  });

  it('shows a wrong current password on its field', async () => {
    mockServer(() =>
      json(422, {
        statusCode: 422,
        code: 'CURRENT_PASSWORD_INVALID',
        message: 'invalid',
      }),
    );
    render(true);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Поточний пароль'), 'wrong-one');
    await fillNew(user);
    await user.click(screen.getByRole('button', { name: 'Змінити пароль' }));
    expect(
      await screen.findByText(ERROR_MESSAGES.CURRENT_PASSWORD_INVALID),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Пароль змінено/)).not.toBeInTheDocument();
  });

  it('validates the new password before calling the API', async () => {
    const calls = mockServer(() => json(500, {}));
    render(true);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Поточний пароль'), 'Password123!');
    await user.type(screen.getByLabelText('Новий пароль'), 'NewPassword1!');
    await user.type(
      screen.getByLabelText('Повторіть новий пароль'),
      'Different1!',
    );
    await user.click(screen.getByRole('button', { name: 'Змінити пароль' }));
    expect(
      await screen.findByText(VALIDATION_MESSAGES.PASSWORDS_MISMATCH),
    ).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});
