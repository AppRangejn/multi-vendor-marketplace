import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { RealtimeCacheSync } from '@/realtime/RealtimeCacheSync';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { fakeRealtime } from '@/test/fake-realtime';
import { dispute, order, sellerOrder } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { Dispute, Order } from '@/types/order';
import { OrderDetailsPage } from './OrderDetailsPage';

interface ServerState {
  current: Order;
  disputes: Dispute[];
  review?: (request: Request) => Response;
  confirm?: (request: Request) => Response;
}

function serve(state: ServerState) {
  return mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/confirm-receipt') && state.confirm)
      return state.confirm(request);
    if (pathname.endsWith('/reviews') && state.review)
      return state.review(request);
    if (pathname.endsWith('/disputes') && request.method === 'POST') {
      state.disputes = [dispute()];
      return json(201, dispute());
    }
    if (pathname.endsWith('/disputes')) {
      return json(200, {
        items: state.disputes,
        meta: { total: 0, limit: 100, offset: 0 },
      });
    }
    return json(200, state.current);
  });
}

function renderDetails() {
  const realtime = fakeRealtime();
  renderWithProviders(
    <>
      <RealtimeCacheSync />
      <Routes>
        <Route path="/account/orders/:orderId" element={<OrderDetailsPage />} />
      </Routes>
    </>,
    {
      route: '/account/orders/order-1',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
      realtime: realtime.client,
    },
  );
  return realtime;
}

const shipped = () =>
  order({
    status: 'SHIPPED',
    sellerOrders: [
      sellerOrder({
        status: 'SHIPPED',
        completedAt: null,
        autoCompleteAt: '2026-01-15T10:00:00.000Z',
      }),
    ],
  });

const completed = () =>
  order({
    status: 'COMPLETED',
    sellerOrders: [
      sellerOrder(),
      sellerOrder({
        id: 'so-2',
        status: 'PROCESSING',
        shippedAt: null,
        completedAt: null,
        seller: { id: 'seller-b', storeName: 'Меблі' },
      }),
    ],
  });

describe('OrderDetailsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows each seller part with its own status and actions', async () => {
    serve({ current: completed(), disputes: [] });
    renderDetails();
    const light = await screen.findByRole('region', { name: 'Світло' });
    const furniture = screen.getByRole('region', { name: 'Меблі' });
    expect(within(light).getByText('Отримано')).toBeInTheDocument();
    expect(
      within(light).getByRole('button', { name: 'Залишити відгук' }),
    ).toBeInTheDocument();
    expect(
      within(light).getByRole('button', { name: 'Відкрити спір' }),
    ).toBeInTheDocument();
    expect(within(furniture).getByText('Комплектується')).toBeInTheDocument();
    expect(
      within(furniture).queryByRole('button', { name: 'Відкрити спір' }),
    ).toBeNull();
  });

  it('submits a review', async () => {
    const posted: Request[] = [];
    serve({
      current: completed(),
      disputes: [],
      review: (request) => {
        posted.push(request);
        return json(201, {});
      },
    });
    renderDetails();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Залишити відгук' }),
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: '4 Stars' }));
    await user.type(within(dialog).getByLabelText(/Коментар/), ' Гарна лампа ');
    await user.click(within(dialog).getByRole('button', { name: 'Надіслати' }));
    expect(await screen.findByText('Відгук надіслано')).toBeInTheDocument();
    expect(await posted[0].clone().json()).toEqual({
      rating: 4,
      text: 'Гарна лампа',
    });
  });

  it('opens a dispute and then shows it instead of the button', async () => {
    serve({ current: completed(), disputes: [] });
    renderDetails();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Відкрити спір' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText('Причина'),
      'Лампа не вмикається',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Відкрити спір' }),
    );
    expect(await screen.findByText(/Спір від/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Відкрити спір' })).toBeNull();
  });

  it('confirms receipt of a shipped part', async () => {
    const posted: Request[] = [];
    const state: ServerState = {
      current: shipped(),
      disputes: [],
      confirm: (request) => {
        posted.push(request);
        state.current = order({
          status: 'COMPLETED',
          sellerOrders: [sellerOrder()],
        });
        return json(200, state.current);
      },
    };
    serve(state);
    renderDetails();
    const light = await screen.findByRole('region', { name: 'Світло' });
    expect(
      within(light).getByText(/закриється автоматично/),
    ).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(
      within(light).getByRole('button', { name: 'Я отримав товар' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Так, отримав' }),
    );
    expect(await screen.findByText('Отримано')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Я отримав товар' }),
    ).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(new URL(posted[0].url).pathname).toBe(
      '/api/v1/orders/order-1/seller-orders/so-1/confirm-receipt',
    );
    expect(posted[0].method).toBe('POST');
  });

  it('shows an error when receipt cannot be confirmed', async () => {
    serve({
      current: shipped(),
      disputes: [],
      confirm: () =>
        json(409, {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'Замовлення вже закрито',
        }),
    });
    renderDetails();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Я отримав товар' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Так, отримав' }),
    );
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('refreshes when the order changes in real time', async () => {
    const state: ServerState = {
      current: order({
        status: 'NEW',
        sellerOrders: [
          sellerOrder({ status: 'NEW', shippedAt: null, completedAt: null }),
        ],
      }),
      disputes: [],
    };
    serve(state);
    const realtime = renderDetails();
    expect(await screen.findByText('Нове')).toBeInTheDocument();
    state.current = order({
      status: 'SHIPPED',
      sellerOrders: [sellerOrder({ status: 'SHIPPED', completedAt: null })],
    });
    act(() =>
      realtime.emit('order.updated', {
        id: 'e1',
        type: 'seller_order.status_changed',
        version: 2,
        occurredAt: '',
        data: { orderId: 'order-1', sellerOrderStatus: 'SHIPPED' },
      }),
    );
    expect(await screen.findAllByText('Відправлено')).not.toHaveLength(0);
  });
});
