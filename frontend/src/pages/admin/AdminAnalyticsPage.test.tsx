import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { AdminAnalyticsPage } from './AdminAnalyticsPage';

const totals = {
  ordersCount: 4,
  unitsSold: 6,
  grossAmount: 100000,
  refundedAmount: 5000,
  netAmount: 95000,
  commissionAmount: 9500,
};
const period = { from: '2026-11-10', to: '2026-12-09' };
const day = (date: string, net: number) => ({
  ...totals,
  day: date,
  netAmount: net,
});
const chart = {
  current: {
    period,
    days: [day('2026-12-08', 40000), day('2026-12-09', 55000)],
    totals,
  },
  previous: {
    period,
    days: [day('2026-11-08', 10000), day('2026-11-09', 20000)],
    totals: { ...totals, netAmount: 30000 },
  },
  change: { netAmount: 216.7, ordersCount: 100, commissionAmount: 216.7 },
};
const seller = {
  ...totals,
  sellerId: 's1',
  storeName: 'Світло',
  sellerEarnings: 85500,
};

function serve() {
  return mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/summary'))
      return json(200, {
        period,
        sales: totals,
        platformRevenue: 9500,
        funnel: {
          cartsCreated: 8,
          ordersPlaced: 5,
          ordersPaid: 4,
          cartToOrderRate: 0.5,
          paymentSuccessRate: 0.8,
        },
      });
    if (pathname.endsWith('/sales-chart')) return json(200, chart);
    if (pathname.endsWith('/top-products'))
      return json(200, {
        period,
        items: [
          {
            productId: 'p1',
            sellerId: 's1',
            title: 'Лампа',
            unitsSold: 6,
            grossAmount: 100000,
          },
        ],
      });
    if (pathname.endsWith('/top-sellers'))
      return json(200, { period, items: [seller] });
    if (pathname.endsWith('/sellers'))
      return json(200, {
        period,
        items: [seller],
        meta: { total: 1, limit: 20, offset: 0 },
      });
    if (pathname.endsWith('/export'))
      return new Response(
        'section,metric,value\nsummary,platformRevenue,9500\n',
        {
          status: 200,
          headers: {
            'content-type': 'text/csv',
            'content-disposition':
              'attachment; filename="report-2026-12-09.csv"',
          },
        },
      );
    return json(404, {});
  });
}

describe('AdminAnalyticsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows platform revenue, conversion, tops and the seller ranking for the period', async () => {
    const calls = serve();
    renderWithProviders(<AdminAnalyticsPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
    });
    expect(await screen.findByText('Виручка платформи')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('4 оплачених з 8 кошиків')).toBeInTheDocument();
    expect(
      await screen.findByText('+216.7% до попередніх 30 днів'),
    ).toBeInTheDocument();
    const top = await screen.findByRole('table', { name: 'Топ-5 товарів' });
    expect(within(top).getByText('Лампа')).toBeInTheDocument();
    const ranking = screen.getByRole('table', { name: 'Виручка по продавцях' });
    expect(within(ranking).getByText(/^855\s₴$/)).toBeInTheDocument();
    const summary = calls.find((call) => call.url.includes('/summary'));
    expect(new URL(summary!.url).searchParams.toString()).toBe(
      'from=2026-11-10&to=2026-12-09',
    );
  });

  it('reloads for a new period and rejects an inverted one', async () => {
    const calls = serve();
    renderWithProviders(<AdminAnalyticsPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
    });
    const user = userEvent.setup();
    await screen.findByText('Виручка платформи');
    const from = screen.getByLabelText('З');
    await user.clear(from);
    await user.type(from, '2026-12-31');
    await user.click(screen.getByRole('button', { name: 'Застосувати' }));
    expect(
      await screen.findByText('Дата початку пізніша за дату завершення'),
    ).toBeInTheDocument();

    await user.clear(from);
    await user.type(from, '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Застосувати' }));
    await vi.waitFor(() =>
      expect(
        calls.some((call) =>
          call.url.includes('/summary?from=2026-12-01&to=2026-12-09'),
        ),
      ).toBe(true),
    );
  });

  it('downloads the report in the chosen format for the selected period', async () => {
    const calls = serve();
    const createObjectURL = vi.fn(() => 'blob:report');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('report-2026-12-09.csv');
      });
    renderWithProviders(<AdminAnalyticsPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
    });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Експорт CSV' }),
    );
    await vi.waitFor(() => expect(click).toHaveBeenCalledOnce());
    const exported = calls.find((call) => call.url.includes('/export'));
    expect(new URL(exported!.url).searchParams.toString()).toBe(
      'from=2026-11-10&to=2026-12-09&format=csv',
    );
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toContain('platformRevenue');
  });
});
