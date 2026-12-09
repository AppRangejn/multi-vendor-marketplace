import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@/constants/roles';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { auction } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { Auction } from '@/types/auction';
import { SellerAuctionsPage } from './SellerAuctionsPage';

const WATCH = '44444444-4444-4444-8444-444444444444';
const VASE = '88888888-8888-4888-8888-888888888888';

function serve() {
  let items: Auction[] = [
    auction(),
    auction({
      productId: VASE,
      title: 'Ваза',
      status: 'UNSOLD',
      bidsCount: 0,
      currentPrice: 50000,
      startPrice: 50000,
      bidStep: 2000,
    }),
  ];
  return mockServer(async (request) => {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname.endsWith(`/${VASE}/relist`)) {
      const body = (await request.clone().json()) as {
        startPrice: number;
        endsAt: string;
      };
      items = items.map((item) =>
        item.productId === VASE
          ? {
              ...item,
              status: 'SCHEDULED',
              round: 2,
              startPrice: body.startPrice,
              currentPrice: body.startPrice,
              endsAt: body.endsAt,
            }
          : item,
      );
      return json(
        200,
        items.find((item) => item.productId === VASE),
      );
    }
    const status = searchParams.get('status');
    const filtered = items.filter((item) => !status || item.status === status);
    return json(200, {
      items: filtered,
      meta: { total: filtered.length, limit: 20, offset: 0 },
    });
  });
}

const renderAuctions = () =>
  renderWithProviders(<SellerAuctionsPage />, {
    preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
      ROLE.CUSTOMER,
      ROLE.SELLER,
    ]),
  });

const rowOf = async (title: string) =>
  (await screen.findByRole('link', { name: title })).closest('tr')!;

describe('SellerAuctionsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists lots with live figures and offers relisting only for unsold ones', async () => {
    serve();
    renderAuctions();
    const watch = await rowOf('Вінтажний годинник');
    expect(watch).toHaveTextContent(/Йдуть торги.*1\s200\s₴.*3/);
    expect(within(watch).queryByRole('button')).toBeNull();
    expect(
      within(await rowOf('Ваза')).getByRole('button', {
        name: 'Виставити повторно',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Вінтажний годинник' }),
    ).toHaveAttribute('href', `/products/${WATCH}`);
  });

  it('filters by status', async () => {
    const calls = serve();
    renderAuctions();
    await rowOf('Ваза');
    await userEvent
      .setup()
      .click(screen.getByRole('tab', { name: 'Не продано' }));
    await waitFor(() =>
      expect(screen.queryByText('Вінтажний годинник')).toBeNull(),
    );
    expect(new URL(calls.at(-1)!.url).searchParams.get('status')).toBe(
      'UNSOLD',
    );
  });

  it('relists an unsold lot with a new start price', async () => {
    const calls = serve();
    renderAuctions();
    const user = userEvent.setup();
    await user.click(
      within(await rowOf('Ваза')).getByRole('button', {
        name: 'Виставити повторно',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    const price = within(dialog).getByLabelText('Стартова ціна, ₴');
    await user.clear(price);
    await user.type(price, '400');
    await user.click(within(dialog).getByRole('button', { name: 'Виставити' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const relist = calls.find((request) =>
      request.url.endsWith(`/${VASE}/relist`),
    )!;
    const body = (await relist.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ startPrice: 40000, bidStep: 2000 });
    expect(Date.parse(body.endsAt as string)).toBeGreaterThan(Date.now());
    const row = await rowOf('Ваза');
    await waitFor(() => expect(row).toHaveTextContent(/Раунд 2.*Скоро старт/));
  });
});
