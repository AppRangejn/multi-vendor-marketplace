import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@/constants/roles';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { dispute } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { AdminDisputesPage } from './AdminDisputesPage';

const DISPUTES = [
  dispute({ id: 'd-open', reason: 'Не працює' }),
  dispute({ id: 'd-review', status: 'UNDER_REVIEW', reason: 'Подряпина' }),
];

function serve() {
  return mockServer((request) => {
    const status = new URL(request.url).searchParams.get('status');
    const items = DISPUTES.filter((item) => !status || item.status === status);
    return json(200, {
      items,
      meta: { total: items.length, limit: 20, offset: 0 },
    });
  });
}

const statusParams = (calls: Request[]) =>
  calls.map((request) => new URL(request.url).searchParams.get('status'));

describe('AdminDisputesPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts with open disputes and links each to its review page', async () => {
    const calls = serve();
    renderWithProviders(<AdminDisputesPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [ROLE.ADMIN]),
    });
    expect(await screen.findByText('Не працює')).toBeInTheDocument();
    expect(screen.queryByText('Подряпина')).toBeNull();
    expect(screen.getByRole('link', { name: 'Розглянути' })).toHaveAttribute(
      'href',
      '/admin/disputes/d-open',
    );
    expect(statusParams(calls)).toEqual(['OPEN']);
  });

  it('switches between statuses and shows all disputes', async () => {
    const calls = serve();
    renderWithProviders(<AdminDisputesPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [ROLE.ADMIN]),
    });
    await screen.findByText('Не працює');
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'На розгляді' }));
    expect(await screen.findByText('Подряпина')).toBeInTheDocument();
    expect(screen.queryByText('Не працює')).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Усі' }));
    expect(await screen.findByText('Не працює')).toBeInTheDocument();
    expect(screen.getByText('Подряпина')).toBeInTheDocument();
    expect(statusParams(calls)).toEqual(['OPEN', 'UNDER_REVIEW', null]);
  });

  it('shows an empty state for a status without disputes', async () => {
    serve();
    renderWithProviders(<AdminDisputesPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [ROLE.ADMIN]),
    });
    await screen.findByText('Не працює');
    await userEvent
      .setup()
      .click(screen.getByRole('tab', { name: 'Вирішено' }));
    expect(await screen.findByText('Спорів немає.')).toBeInTheDocument();
  });
});
