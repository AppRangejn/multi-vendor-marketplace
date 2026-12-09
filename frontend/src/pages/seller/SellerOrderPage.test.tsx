import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { API_HEADER } from '@/constants/api';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { sellerOrderDetail } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { SellerOrder } from '@/types/seller';
import { SellerOrderPage } from './SellerOrderPage';

function serve(state: { order: SellerOrder }) {
  return mockServer(async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/process'))
      state.order = { ...state.order, status: 'PROCESSING' };
    if (pathname.endsWith('/refunds')) {
      const body = (await request.clone().json()) as {
        items: { quantity: number }[];
      };
      const quantity = body.items[0].quantity;
      state.order = {
        ...state.order,
        refundedAmount: quantity * 2500,
        items: state.order.items.map((item) => ({
          ...item,
          refundedQuantity: quantity,
        })),
      };
    }
    return json(200, state.order);
  });
}

function renderOrder() {
  renderWithProviders(
    <Routes>
      <Route
        path="/seller/orders/:sellerOrderId"
        element={<SellerOrderPage />}
      />
    </Routes>,
    {
      route: '/seller/orders/so-1',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
        'CUSTOMER',
        'SELLER',
      ]),
    },
  );
}

describe('SellerOrderPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('moves the order to the next status', async () => {
    const calls = serve({ order: sellerOrderDetail() });
    renderOrder();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Взяти в роботу' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Відправлено' }),
    ).toBeInTheDocument();
    expect(
      calls.some(
        (call) => call.method === 'POST' && call.url.endsWith('/so-1/process'),
      ),
    ).toBe(true);
  });

  it('refunds selected items with an idempotency key', async () => {
    const calls = serve({ order: sellerOrderDetail({ status: 'SHIPPED' }) });
    renderOrder();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Повернення коштів' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Причина'), 'Подряпина');
    await user.click(
      within(dialog).getByRole('button', { name: 'Повернути кошти' }),
    );
    expect(
      await within(dialog).findByText('Оберіть хоча б одну позицію'),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Збільшити кількість' }),
    );
    expect(
      within(dialog).getByText(/До повернення: 25\s₴/),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: 'Повернути кошти' }),
    );

    await screen.findByText(/^−25\s₴$/);
    const refund = calls.find((call) => call.url.endsWith('/refunds'));
    expect(refund?.headers.get(API_HEADER.IDEMPOTENCY_KEY)).toMatch(
      /[0-9a-f-]{36}/,
    );
    expect(await refund?.clone().json()).toEqual({
      reason: 'Подряпина',
      restock: true,
      items: [{ itemId: 'item-1', quantity: 1 }],
    });
  });

  it('cancels a new order with a reason', async () => {
    const state = { order: sellerOrderDetail() };
    const calls = mockServer(async (request) => {
      if (request.url.endsWith('/cancel')) {
        const { reason } = (await request.clone().json()) as { reason: string };
        state.order = {
          ...state.order,
          status: 'CANCELLED',
          cancelReason: reason,
        };
      }
      return json(200, state.order);
    });
    renderOrder();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Скасувати' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText('Причина'),
      'Немає на складі',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Скасувати замовлення' }),
    );
    expect(
      await screen.findByText('Причина скасування: Немає на складі'),
    ).toBeInTheDocument();
    expect(calls.some((call) => call.url.endsWith('/cancel'))).toBe(true);
  });
});
