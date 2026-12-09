import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { sellerProduct } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { SellerProduct } from '@/types/seller';
import { SellerProductsPage } from './SellerProductsPage';

const page = (items: SellerProduct[]) => ({
  items,
  meta: { total: items.length, limit: 20, offset: 0 },
});

describe('SellerProductsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows statuses, the moderation note and the allowed actions', async () => {
    mockServer(() =>
      json(
        200,
        page([
          sellerProduct({ id: 'p1', title: 'Чернетка', status: 'DRAFT' }),
          sellerProduct({
            id: 'p2',
            title: 'Відхилений',
            status: 'REJECTED',
            moderationNote: 'Немає фото',
          }),
          sellerProduct({
            id: 'p3',
            title: 'На перевірці',
            status: 'PENDING_MODERATION',
          }),
        ]),
      ),
    );
    renderWithProviders(<SellerProductsPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['SELLER']),
    });
    const pending = (await screen.findByText('На перевірці')).closest(
      'tr',
    ) as HTMLElement;
    expect(within(pending).queryByRole('button')).toBeNull();
    const rejected = screen
      .getByText('Відхилений')
      .closest('tr') as HTMLElement;
    expect(within(rejected).getByText('Немає фото')).toBeInTheDocument();
    expect(
      within(rejected).getByRole('button', { name: 'На модерацію' }),
    ).toBeInTheDocument();
  });

  it('submits a draft for moderation after confirmation', async () => {
    const state = {
      items: [sellerProduct({ id: 'p1', title: 'Лампа-чернетка' })],
    };
    const calls = mockServer((request) => {
      if (request.method === 'POST') {
        state.items = [{ ...state.items[0], status: 'PENDING_MODERATION' }];
        return json(200, state.items[0]);
      }
      return json(200, page(state.items));
    });
    renderWithProviders(<SellerProductsPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['SELLER']),
    });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'На модерацію' }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Відправити',
      }),
    );
    const row = (await screen.findByText('Лампа-чернетка')).closest(
      'tr',
    ) as HTMLElement;
    expect(await within(row).findByText('На модерації')).toBeInTheDocument();
    expect(
      calls.some(
        (call) =>
          call.method === 'POST' && call.url.endsWith('/products/p1/submit'),
      ),
    ).toBe(true);
  });
});
