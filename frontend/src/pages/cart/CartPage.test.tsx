import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { ERROR_MESSAGES } from '@/constants/messages';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { cart, order } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { Cart } from '@/types/cart';
import { findLine, recalculate } from '@/utils/cart';
import { CartPage } from './CartPage';
import { CheckoutSuccessPage } from './CheckoutSuccessPage';

const LAMP = '11111111-1111-4111-8111-111111111111';

function serve(current: () => Cart, checkout?: (request: Request) => Response) {
  let state: Cart | null = null;
  return mockServer(async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/checkout') && checkout) return checkout(request);
    if (request.method === 'PUT') {
      const { quantity } = (await request.clone().json()) as {
        quantity: number;
      };
      state = current();
      const line = findLine(state, pathname.split('/').at(-1)!);
      if (line) line.quantity = quantity;
      recalculate(state);
      return json(200, state);
    }
    return json(200, state ?? current());
  });
}

const renderCart = () =>
  renderWithProviders(
    <Routes>
      <Route path="/cart" element={<CartPage />} />
      <Route path="/checkout/success" element={<CheckoutSuccessPage />} />
    </Routes>,
    { route: '/cart', preloadedState: authState(AUTH_STATUS.AUTHENTICATED) },
  );

describe('CartPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('groups items by seller with subtotals and total', async () => {
    serve(() => cart());
    renderCart();
    const light = await screen.findByRole('region', { name: 'Світло' });
    expect(within(light).getByText(/Разом у продавця: 50/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Меблі' })).toBeInTheDocument();
    expect(screen.getByText(/розділене на 2 частини/)).toBeInTheDocument();
    expect(screen.getByText(/^90\s₴$/)).toBeInTheDocument();
  });

  it('updates the quantity optimistically and sends the new value', async () => {
    const calls = serve(() => cart());
    renderCart();
    const group = await screen.findByRole('group', {
      name: 'Кількість: Лампа',
    });
    await userEvent
      .setup()
      .click(
        within(group).getByRole('button', { name: 'Збільшити кількість' }),
      );
    expect(within(group).getByText('3')).toBeInTheDocument();
    const put = calls.find((request) => request.method === 'PUT')!;
    expect(new URL(put.url).pathname).toMatch(
      new RegExp(`/cart/items/${LAMP}$`),
    );
    expect(await put.clone().json()).toEqual({ quantity: 3 });
  });

  it('offers to reduce a line to the available stock', async () => {
    const withProblem = cart();
    Object.assign(findLine(withProblem, LAMP)!, {
      problem: 'INSUFFICIENT_STOCK',
      availableStock: 1,
    });
    const calls = serve(() => withProblem);
    renderCart();
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Залишити 1' }));
    const put = calls.find((request) => request.method === 'PUT')!;
    expect(await put.clone().json()).toEqual({ quantity: 1 });
  });

  it('blocks checkout while lines have problems', async () => {
    const withProblem = cart();
    findLine(withProblem, LAMP)!.problem = 'UNAVAILABLE';
    serve(() => ({ ...withProblem, checkoutReady: false }));
    renderCart();
    expect(
      await screen.findByRole('button', { name: 'Оформити замовлення' }),
    ).toBeDisabled();
  });

  it('checks out with the expected total and an idempotency key', async () => {
    const posted: Request[] = [];
    serve(
      () => cart(),
      (request) => {
        posted.push(request);
        return json(201, order());
      },
    );
    renderCart();
    await userEvent
      .setup()
      .click(
        await screen.findByRole('button', { name: 'Оформити замовлення' }),
      );
    expect(
      await screen.findByRole('heading', { name: 'Замовлення оформлено' }),
    ).toBeInTheDocument();
    expect(await posted[0].clone().json()).toEqual({ expectedTotal: 9000 });
    expect(posted[0].headers.get('Idempotency-Key')).toBeTruthy();
    expect(screen.getByText(/Світло, Меблі/)).toBeInTheDocument();
  });

  it('retries a busy checkout with the same idempotency key', async () => {
    const posted: Request[] = [];
    serve(
      () => cart(),
      (request) => {
        posted.push(request);
        return posted.length === 1
          ? json(503, {
              statusCode: 503,
              code: 'SERVICE_UNAVAILABLE',
              message: 'busy',
            })
          : json(201, order());
      },
    );
    renderCart();
    const user = userEvent.setup();
    const submit = await screen.findByRole('button', {
      name: 'Оформити замовлення',
    });

    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.SERVICE_UNAVAILABLE,
    );
    await user.click(submit);

    expect(
      await screen.findByRole('heading', { name: 'Замовлення оформлено' }),
    ).toBeInTheDocument();
    expect(posted).toHaveLength(2);
    expect(posted[1].headers.get('Idempotency-Key')).toBe(
      posted[0].headers.get('Idempotency-Key'),
    );
  });

  it('starts over with a new idempotency key when the old one was used for another request', async () => {
    const posted: Request[] = [];
    serve(
      () => cart(),
      (request) => {
        posted.push(request);
        return posted.length === 1
          ? json(422, {
              statusCode: 422,
              code: 'IDEMPOTENCY_KEY_REUSED',
              message: 'reused',
            })
          : json(201, order());
      },
    );
    renderCart();
    const user = userEvent.setup();
    const submit = await screen.findByRole('button', {
      name: 'Оформити замовлення',
    });

    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.IDEMPOTENCY_KEY_REUSED,
    );
    await user.click(submit);

    expect(
      await screen.findByRole('heading', { name: 'Замовлення оформлено' }),
    ).toBeInTheDocument();
    expect(posted).toHaveLength(2);
    expect(posted[1].headers.get('Idempotency-Key')).toBeTruthy();
    expect(posted[1].headers.get('Idempotency-Key')).not.toBe(
      posted[0].headers.get('Idempotency-Key'),
    );
  });

  it('refreshes the cart when prices changed', async () => {
    let current = cart();
    const calls = serve(
      () => current,
      () => {
        current = cart();
        findLine(current, LAMP)!.unitPrice = 3000;
        recalculate(current);
        return json(409, {
          statusCode: 409,
          code: 'PRICE_CHANGED',
          message: 'x',
        });
      },
    );
    renderCart();
    await userEvent
      .setup()
      .click(
        await screen.findByRole('button', { name: 'Оформити замовлення' }),
      );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.PRICE_CHANGED,
    );
    expect(await screen.findByText(/^100\s₴$/)).toBeInTheDocument();
    expect(
      calls.filter((request) => request.method === 'GET').length,
    ).toBeGreaterThan(1);
  });

  it('shows an empty state', async () => {
    serve(() => ({ ...cart(), sellers: [], checkoutReady: false }));
    renderCart();
    expect(
      await screen.findByRole('heading', { name: 'Кошик порожній' }),
    ).toBeInTheDocument();
  });

  it('holds checkout until the cart changes are saved', async () => {
    let release: (response: Response) => void = () => undefined;
    mockServer((request) =>
      request.method === 'PUT'
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : json(200, cart()),
    );
    renderCart();
    const user = userEvent.setup();
    const group = await screen.findByRole('group', {
      name: 'Кількість: Лампа',
    });
    const checkout = screen.getByRole('button', {
      name: 'Оформити замовлення',
    });
    expect(checkout).toBeEnabled();

    await user.click(
      within(group).getByRole('button', { name: 'Збільшити кількість' }),
    );

    expect(checkout).toBeDisabled();
    const saved = cart();
    findLine(saved, LAMP)!.quantity = 3;
    recalculate(saved);
    release(json(200, saved));
    await waitFor(() => expect(checkout).toBeEnabled());
  });

  it('rolls back and explains when a change is rejected', async () => {
    mockServer((request) =>
      request.method === 'PUT'
        ? json(409, {
            statusCode: 409,
            code: 'OUT_OF_STOCK',
            message: 'Not enough stock',
          })
        : json(200, cart()),
    );
    renderCart();
    const group = await screen.findByRole('group', {
      name: 'Кількість: Лампа',
    });

    await userEvent
      .setup()
      .click(
        within(group).getByRole('button', { name: 'Збільшити кількість' }),
      );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.OUT_OF_STOCK!,
    );
    expect(within(group).getByText('2')).toBeInTheDocument();
  });
});
