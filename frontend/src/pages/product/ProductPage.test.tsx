import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { fakeRealtime } from '@/test/fake-realtime';
import { product } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { ProductPage } from './ProductPage';

const ID = '11111111-1111-4111-8111-111111111111';

function serve(status = 200) {
  mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/similar')) return json(200, []);
    if (pathname.endsWith('/reviews')) {
      return json(200, {
        items: [
          {
            id: 'r1',
            productId: ID,
            rating: 5,
            text: 'Чудова лампа',
            author: { displayName: 'О***' },
            verifiedPurchase: true,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        meta: { total: 1, limit: 10, offset: 0 },
      });
    }
    return status === 200
      ? json(200, product())
      : json(status, { statusCode: status, code: 'NOT_FOUND', message: 'x' });
  });
}

const renderProduct = (realtime = fakeRealtime()) => {
  renderWithProviders(
    <Routes>
      <Route path="/products/:productId" element={<ProductPage />} />
    </Routes>,
    {
      route: `/products/${ID}`,
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
      realtime: realtime.client,
    },
  );
  return realtime;
};

describe('ProductPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the product, seller link and reviews', async () => {
    serve();
    renderProduct();
    expect(
      await screen.findByRole('heading', { name: 'Лампа', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Світло' })).toHaveAttribute(
      'href',
      '/?sellerId=22222222-2222-4222-8222-222222222222',
    );
    expect(await screen.findByText('Чудова лампа')).toBeInTheDocument();
  });

  it('updates stock live', async () => {
    serve();
    const realtime = renderProduct();
    await screen.findByText('В наявності');
    act(() =>
      realtime.update(`product:${ID}`, 9, {
        productId: ID,
        stock: 2,
        available: true,
      }),
    );
    expect(screen.getByText('Залишилось 2 шт.')).toBeInTheDocument();
    act(() =>
      realtime.update(`product:${ID}`, 10, {
        productId: ID,
        stock: 0,
        available: true,
      }),
    );
    expect(screen.getByText('Немає в наявності')).toBeInTheDocument();
  });

  it('shows 404 for a missing product', async () => {
    serve(404);
    renderProduct();
    expect(
      await screen.findByRole('heading', { name: 'Сторінку не знайдено' }),
    ).toBeInTheDocument();
  });
});
