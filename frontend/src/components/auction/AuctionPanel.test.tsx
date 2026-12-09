import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { fakeRealtime } from '@/test/fake-realtime';
import { auction } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { Auction } from '@/types/auction';
import { AuctionPanel } from './AuctionPanel';

const LOT = '44444444-4444-4444-8444-444444444444';
const ME = 'user-1';

interface Handlers {
  lot?: Auction;
  bid?: (request: Request) => Response;
  checkout?: (request: Request) => Response;
}

function serve({ lot = auction(), bid, checkout }: Handlers = {}) {
  return mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (request.method === 'POST' && pathname.endsWith('/bids') && bid)
      return bid(request);
    if (
      request.method === 'POST' &&
      pathname.endsWith('/checkout') &&
      checkout
    ) {
      return checkout(request);
    }
    if (pathname.endsWith('/bids')) return json(200, []);
    return json(200, lot);
  });
}

function renderPanel(status: 'anonymous' | 'authenticated' = 'authenticated') {
  const realtime = fakeRealtime();
  const view = renderWithProviders(<AuctionPanel productId={LOT} />, {
    preloadedState: authState(
      status === 'authenticated'
        ? AUTH_STATUS.AUTHENTICATED
        : AUTH_STATUS.ANONYMOUS,
    ),
    realtime: realtime.client,
  });
  return { ...view, realtime };
}

describe('AuctionPanel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks guests to sign in', async () => {
    serve();
    renderPanel('anonymous');
    expect(
      await screen.findByRole('link', { name: /Увійдіть/ }),
    ).toHaveAttribute('href', '/login');
    expect(screen.getByRole('timer')).toBeInTheDocument();
  });

  it('places a bid in minor units with an idempotency key', async () => {
    const posted: Request[] = [];
    serve({
      bid: (request) => {
        posted.push(request);
        return json(201, {
          bid: {
            id: 'b',
            amount: 130000,
            round: 1,
            bidder: { id: ME, displayName: 'B***' },
            createdAt: '',
          },
          auction: auction({
            currentPrice: 130000,
            minNextBid: 135000,
            leadingBidderId: ME,
            version: 6,
          }),
        });
      },
    });
    renderPanel();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Ваша ставка/), '1300');
    await user.click(screen.getByRole('button', { name: 'Зробити ставку' }));
    expect(await screen.findByText('Ваша ставка лідирує.')).toBeInTheDocument();
    expect(await posted[0].clone().json()).toEqual({ amount: 130000 });
    expect(posted[0].headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reuses the idempotency key when retrying after a network failure', async () => {
    const keys: (string | null)[] = [];
    let fail = true;
    serve({
      bid: (request) => {
        keys.push(request.headers.get('Idempotency-Key'));
        if (fail) {
          fail = false;
          throw new TypeError('network');
        }
        return json(201, { bid: {}, auction: auction({ version: 6 }) });
      },
    });
    renderPanel();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Ваша ставка/), '1300');
    await user.click(screen.getByRole('button', { name: 'Зробити ставку' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Немає з’єднання',
    );
    await user.click(screen.getByRole('button', { name: 'Зробити ставку' }));
    await vi.waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBe(keys[1]);
  });

  it('explains a rejected bid', async () => {
    serve({
      bid: () =>
        json(422, {
          statusCode: 422,
          code: 'BID_TOO_LOW',
          message: 'x',
          details: { minNextBid: 140000 },
        }),
    });
    renderPanel();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Ваша ставка/), '1250');
    await user.click(screen.getByRole('button', { name: 'Зробити ставку' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ставку вже перебили',
    );
  });

  it('follows live price updates', async () => {
    serve();
    const { realtime } = renderPanel();
    await screen.findByText(/1\s200/);
    act(() =>
      realtime.update(`auction:${LOT}`, 6, {
        productId: LOT,
        currentPrice: 150000,
        minNextBid: 155000,
        bidsCount: 4,
        leadingBidderId: ME,
      }),
    );
    expect(await screen.findByText(/1\s500/)).toBeInTheDocument();
    expect(screen.getByText('Ваша ставка лідирує.')).toBeInTheDocument();
    expect(screen.getByText('Ставок: 4')).toBeInTheDocument();
  });

  it('lets the winner check out', async () => {
    const checkout = vi.fn(() =>
      json(201, {
        id: 'o1',
        status: 'PAID',
        totalAmount: 150000,
        refundedAmount: 0,
        currency: 'UAH',
        hasCancellations: false,
        createdAt: '',
        updatedAt: '',
      }),
    );
    serve({
      lot: auction({
        status: 'AWAITING_CHECKOUT',
        winnerId: ME,
        currentPrice: 150000,
        checkoutDeadline: new Date(Date.now() + 86_400_000).toISOString(),
      }),
      checkout,
    });
    renderPanel();
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: /Оформити покупку/ }));
    expect(await screen.findByText(/Замовлення створено/)).toBeInTheDocument();
    expect(checkout).toHaveBeenCalledTimes(1);
  });

  it('keeps the checkout key for a busy server but drops a rejected one', async () => {
    const keys: (string | null)[] = [];
    const failures = [
      json(503, { statusCode: 503, code: 'SERVICE_UNAVAILABLE', message: 'x' }),
      json(422, {
        statusCode: 422,
        code: 'IDEMPOTENCY_KEY_REUSED',
        message: 'x',
      }),
    ];
    serve({
      lot: auction({
        status: 'AWAITING_CHECKOUT',
        winnerId: ME,
        currentPrice: 150000,
        checkoutDeadline: new Date(Date.now() + 86_400_000).toISOString(),
      }),
      checkout: (request) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return (
          failures.shift() ??
          json(201, {
            id: 'o1',
            status: 'PAID',
            totalAmount: 150000,
            refundedAmount: 0,
            currency: 'UAH',
            hasCancellations: false,
            createdAt: '',
            updatedAt: '',
          })
        );
      },
    });
    renderPanel();
    const user = userEvent.setup();
    const submit = await screen.findByRole('button', {
      name: /Оформити покупку/,
    });

    await user.click(submit);
    await screen.findAllByText(ERROR_MESSAGES.SERVICE_UNAVAILABLE);
    await user.click(submit);
    await screen.findAllByText(ERROR_MESSAGES.IDEMPOTENCY_KEY_REUSED);
    await user.click(submit);

    expect(await screen.findByText(/Замовлення створено/)).toBeInTheDocument();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBeTruthy();
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('does not let the seller bid on their own lot', async () => {
    serve({ lot: auction({ sellerId: ME }) });
    renderPanel();
    expect(await screen.findByText(/Це ваш лот/)).toBeInTheDocument();
  });
});
