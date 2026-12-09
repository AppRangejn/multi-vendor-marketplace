import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { dispute } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { Dispute } from '@/types/order';
import { DisputesPage } from './DisputesPage';

const page = (items: Dispute[], total = items.length) => ({
  items,
  meta: { total, limit: 20, offset: 0 },
});

const renderDisputes = () =>
  renderWithProviders(<DisputesPage />, {
    preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
  });

describe('DisputesPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists disputes with their outcome and a link to the order', async () => {
    mockServer(() =>
      json(
        200,
        page([
          dispute({
            id: 'd-2',
            orderId: 'order-2',
            status: 'RESOLVED',
            resolution: 'PARTIAL_REFUND',
            refundAmount: 10000,
            resolutionNote: 'Компенсація за подряпину',
          }),
        ]),
      ),
    );
    renderDisputes();
    expect(await screen.findByText('Вирішено')).toBeInTheDocument();
    expect(
      screen.getByText(/Часткове повернення/).closest('p'),
    ).toHaveTextContent(/100\s₴ · Компенсація за подряпину/);
    expect(screen.getByRole('link', { name: 'До замовлення' })).toHaveAttribute(
      'href',
      '/account/orders/order-2',
    );
  });

  it('explains how to open a dispute when there are none', async () => {
    mockServer(() => json(200, page([])));
    renderDisputes();
    expect(await screen.findByText(/Спорів немає/)).toBeInTheDocument();
  });

  it('pages through the disputes', async () => {
    const calls = mockServer(() => json(200, page([dispute()], 45)));
    renderDisputes();
    const pagination = await screen.findByRole('navigation');
    await userEvent
      .setup()
      .click(within(pagination).getByRole('button', { name: /page 3/ }));
    await vi.waitFor(() =>
      expect(new URL(calls.at(-1)!.url).searchParams.get('offset')).toBe('40'),
    );
  });
});
