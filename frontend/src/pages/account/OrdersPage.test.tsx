import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { order, sellerOrder } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { OrdersPage } from './OrdersPage';

describe('OrdersPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists orders and filters by status through the API', async () => {
    const calls = mockServer(() =>
      json(200, {
        items: [order({ status: 'SHIPPED', sellerOrders: [sellerOrder()] })],
        meta: { total: 1, limit: 10, offset: 0 },
      }),
    );
    renderWithProviders(<OrdersPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
      route: '/account/orders',
    });
    const link = (await screen.findByText(/Замовлення від/)).closest('a')!;
    expect(link).toHaveAttribute('href', '/account/orders/order-1');
    expect(screen.getByText('Відправлено')).toBeInTheDocument();
    expect(screen.getByText(/Продавців: 1 · Світло/)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Статус' }));
    await user.click(screen.getByRole('option', { name: 'Виконано' }));
    await vi.waitFor(() =>
      expect(new URL(calls.at(-1)!.url).searchParams.get('status')).toBe(
        'COMPLETED',
      ),
    );
  });
});
