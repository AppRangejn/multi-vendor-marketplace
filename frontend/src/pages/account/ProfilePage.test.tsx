import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { authResponse } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { ProfilePage } from './ProfilePage';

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
});
