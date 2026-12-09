import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@/constants/roles';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { LedgerEntry, Payout, SellerBalance } from '@/types/seller';
import { SellerFinancePage } from './SellerFinancePage';

const ORDER = '77777777-7777-4777-8777-777777777777';

const balance: SellerBalance = {
  currency: 'UAH',
  grossSales: 100000,
  commission: 10000,
  refunds: 5000,
  paidOut: 20000,
  balance: 65000,
  availableForPayout: 40000,
  onHold: 25000,
};

const ledger: LedgerEntry[] = [
  {
    id: 'l-1',
    type: 'SALE',
    amount: 100000,
    currency: 'UAH',
    sellerOrderId: ORDER,
    sellerOrderItemId: null,
    payoutId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'l-2',
    type: 'COMMISSION',
    amount: -10000,
    currency: 'UAH',
    sellerOrderId: ORDER,
    sellerOrderItemId: null,
    payoutId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
];

const payouts: Payout[] = [
  {
    id: 'p-1',
    amount: 20000,
    currency: 'UAH',
    status: 'PAID',
    paidAt: '2026-12-05T10:00:00.000Z',
    createdAt: '2026-12-04T10:00:00.000Z',
  },
];

const paged = <T,>(items: T[], total = items.length) => ({
  items,
  meta: { total, limit: 20, offset: 0 },
});

function serve(ledgerTotal?: number) {
  return mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/balance')) return json(200, balance);
    if (pathname.endsWith('/ledger')) {
      return json(200, paged(ledger, ledgerTotal));
    }
    return json(200, paged(payouts));
  });
}

const renderFinance = () =>
  renderWithProviders(<SellerFinancePage />, {
    preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
      ROLE.CUSTOMER,
      ROLE.SELLER,
    ]),
  });

const statValue = (label: string) =>
  screen.getByText(label).nextElementSibling!;

describe('SellerFinancePage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the balance split and the ledger with signed amounts', async () => {
    serve();
    renderFinance();
    const table = await screen.findByRole('table', { name: 'Операції' });

    expect(statValue('Доступно до виплати')).toHaveTextContent(/400\s₴/);
    expect(statValue('На утриманні')).toHaveTextContent(/250\s₴/);
    const [sale, commission] = within(table).getAllByRole('row').slice(1);
    expect(sale).toHaveTextContent(/Продаж.*\+1\s000\s₴/);
    expect(commission).toHaveTextContent(/Комісія платформи.*-100\s₴/);
    expect(
      within(sale).getByRole('link', { name: `№${ORDER.slice(0, 8)}` }),
    ).toHaveAttribute('href', `/seller/orders/${ORDER}`);
  });

  it('switches to payouts', async () => {
    serve();
    renderFinance();
    await screen.findByRole('table', { name: 'Операції' });
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Виплати' }));
    const table = await screen.findByRole('table', { name: 'Виплати' });
    const [, payout] = within(table).getAllByRole('row');
    expect(payout).toHaveTextContent(/Виплачено.*200\s₴/);
  });

  it('pages through the ledger', async () => {
    const calls = serve(45);
    renderFinance();
    await screen.findByRole('table', { name: 'Операції' });
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /page 2/ }));
    await vi.waitFor(() => {
      const last = calls
        .map((request) => new URL(request.url))
        .filter((url) => url.pathname.endsWith('/ledger'))
        .at(-1)!;
      expect(last.searchParams.get('offset')).toBe('20');
    });
  });
});
