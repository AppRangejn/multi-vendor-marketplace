import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { VALIDATION_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { categories, sellerProduct } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { SellerProduct } from '@/types/seller';
import { ProductFormPage } from './ProductFormPage';

function serve(state: {
  product: SellerProduct;
  patch?: (request: Request) => Response;
}) {
  return mockServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/categories')) return json(200, categories());
    if (request.method === 'POST' && pathname.endsWith('/submit'))
      return json(200, { ...state.product, status: 'PENDING_MODERATION' });
    if (request.method === 'POST') return json(201, state.product);
    if (request.method === 'PATCH' && state.patch) return state.patch(request);
    return json(200, state.product);
  });
}

function renderForm(route: string) {
  renderWithProviders(
    <Routes>
      <Route path="/seller/products" element={<p>products list</p>} />
      <Route path="/seller/products/new" element={<ProductFormPage />} />
      <Route path="/seller/products/:productId" element={<ProductFormPage />} />
    </Routes>,
    {
      route,
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
        'CUSTOMER',
        'SELLER',
      ]),
    },
  );
}

const sent = (calls: Request[], method: string, suffix = '') =>
  calls.filter(
    (call) =>
      call.method === method && new URL(call.url).pathname.endsWith(suffix),
  );

describe('ProductFormPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('creates a fixed-price product in kopiykas and submits it for moderation', async () => {
    const calls = serve({ product: sellerProduct({ id: 'p-new' }) });
    renderForm('/seller/products/new');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Назва'), 'Нова лампа');
    await user.click(screen.getByLabelText('Категорія'));
    await user.click(await screen.findByRole('option', { name: 'Дім' }));
    await user.type(screen.getByLabelText('Опис'), 'Тепле світло');
    await user.type(screen.getByLabelText('Ціна, ₴'), '125.50');
    await user.type(screen.getByLabelText('Кількість на складі'), '4');
    await user.click(
      screen.getByRole('button', {
        name: 'Зберегти і відправити на модерацію',
      }),
    );

    expect(await screen.findByText('products list')).toBeInTheDocument();
    expect(
      await sent(calls, 'POST', '/seller/products')[0].clone().json(),
    ).toEqual({
      type: 'FIXED_PRICE',
      categoryId: '33333333-3333-4333-8333-333333333333',
      title: 'Нова лампа',
      description: 'Тепле світло',
      price: 12550,
      stock: 4,
    });
    expect(sent(calls, 'POST', '/p-new/submit')).toHaveLength(1);
  });

  it('asks for auction terms when the product is a lot', async () => {
    serve({ product: sellerProduct() });
    renderForm('/seller/products/new');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Аукціон' }));
    expect(screen.queryByLabelText('Ціна, ₴')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));
    expect(
      await screen.findAllByText(VALIDATION_MESSAGES.REQUIRED),
    ).not.toHaveLength(0);
    expect(screen.getByLabelText('Стартова ціна, ₴')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('sends the version and reloads the product when it changed elsewhere', async () => {
    const state = {
      product: sellerProduct({ status: 'ACTIVE', version: 3 }),
      patch: () => {
        state.product = {
          ...state.product,
          title: 'Оновлено в іншій вкладці',
          version: 4,
        };
        return json(409, {
          statusCode: 409,
          code: 'STALE_VERSION',
          message: 'stale',
        });
      },
    };
    const calls = serve(state);
    renderForm(`/seller/products/${state.product.id}`);
    const user = userEvent.setup();
    expect(
      await screen.findByText(/поверне товар на модерацію/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /відправити на модерацію/ }),
    ).toBeNull();
    const stock = await screen.findByLabelText('Кількість на складі');
    await user.clear(stock);
    await user.type(stock, '7');
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(await sent(calls, 'PATCH')[0].clone().json()).toMatchObject({
      version: 3,
      stock: 7,
    });
    expect(
      await screen.findByDisplayValue('Оновлено в іншій вкладці'),
    ).toBeInTheDocument();
  });

  it('does not offer editing once a lot has bids', async () => {
    serve({
      product: sellerProduct({
        type: 'AUCTION',
        status: 'ACTIVE',
        price: null,
        auction: {
          startPrice: 10000,
          bidStep: 100,
          currentPrice: 10500,
          minNextBid: 10600,
          bidsCount: 2,
          startsAt: '2026-12-01T00:00:00.000Z',
          endsAt: '2026-12-31T00:00:00.000Z',
          status: 'ACTIVE',
        },
      }),
    });
    renderForm('/seller/products/11111111-1111-4111-8111-111111111111');
    expect(await screen.findByText(/уже зроблено ставки/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Зберегти' })).toBeNull();
    expect(within(document.body).queryByLabelText('Назва')).toBeNull();
  });
});
