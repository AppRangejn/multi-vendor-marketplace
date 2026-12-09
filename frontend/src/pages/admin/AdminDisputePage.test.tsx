import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { dispute, sellerOrderDetail } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { Dispute } from '@/types/order';
import { AdminDisputePage } from './AdminDisputePage';

describe('AdminDisputePage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes a dispute into review and resolves it with a partial refund', async () => {
    const sellerOrder = sellerOrderDetail({ id: 'so-1', status: 'COMPLETED' });
    const state: { current: Dispute } = {
      current: dispute({
        id: 'd1',
        sellerOrderId: 'so-1',
        orderId: 'order-1',
        status: 'OPEN',
      }),
    };
    const calls = mockServer(async (request) => {
      const { pathname } = new URL(request.url);
      if (pathname.endsWith('/review'))
        state.current = { ...state.current, status: 'UNDER_REVIEW' };
      if (pathname.endsWith('/resolve')) {
        state.current = {
          ...state.current,
          status: 'RESOLVED',
          resolution: 'PARTIAL_REFUND',
          refundAmount: 2500,
          resolutionNote: 'Одна лампа з браком',
        };
      }
      if (pathname.startsWith('/api/v1/admin/orders/')) {
        return json(200, {
          id: 'order-1',
          status: 'COMPLETED',
          totalAmount: 5000,
          refundedAmount: 0,
          currency: 'UAH',
          hasCancellations: false,
          createdAt: '',
          updatedAt: '',
          customerId: 'c1',
          commissionTotal: 250,
          sellerOrders: [sellerOrder],
        });
      }
      return json(200, state.current);
    });
    renderWithProviders(
      <Routes>
        <Route
          path="/admin/disputes/:disputeId"
          element={<AdminDisputePage />}
        />
      </Routes>,
      {
        route: '/admin/disputes/d1',
        preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
      },
    );
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: 'Взяти на розгляд' }),
    );
    expect(await screen.findByText('На розгляді')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Взяти на розгляд' }),
    ).toBeNull();

    await user.click(
      screen.getByRole('radio', { name: 'Часткове повернення' }),
    );
    await user.type(
      screen.getByLabelText('Коментар до рішення'),
      'Одна лампа з браком',
    );
    await user.click(screen.getByRole('button', { name: 'Винести рішення' }));
    expect(
      await screen.findByText('Оберіть хоча б одну позицію'),
    ).toBeInTheDocument();

    const lamp = screen.getByRole('group', { name: 'Лампа' });
    await user.click(
      within(lamp).getByRole('button', { name: 'Збільшити кількість' }),
    );
    await user.click(screen.getByLabelText('Повернути товар на склад'));
    expect(
      screen.getByText(/Покупцю буде повернено: 25\s₴/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Винести рішення' }));

    expect(await screen.findByText(/повернено 25\s₴/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Винести рішення' }),
    ).toBeNull();
    const resolved = calls.find((call) => call.url.endsWith('/resolve'));
    expect(await resolved?.clone().json()).toEqual({
      resolution: 'PARTIAL_REFUND',
      note: 'Одна лампа з браком',
      restock: true,
      items: [{ itemId: 'item-1', quantity: 1 }],
    });
  });
});
