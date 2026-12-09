import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { cart, product } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { AddToCart } from './AddToCart';

const live = { stock: 12, price: 2500, available: true };

describe('AddToCart', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks guests to sign in', () => {
    renderWithProviders(<AddToCart product={product()} live={live} />, {
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(
      screen.getByRole('link', { name: 'Увійдіть, щоб купити' }),
    ).toBeInTheDocument();
  });

  it('adds on top of what is already in the cart', async () => {
    const calls = mockServer(() => json(200, cart()));
    renderWithProviders(<AddToCart product={product()} live={live} />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    expect(await screen.findByText(/У кошику: 2 шт/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Збільшити кількість' }),
    );
    await user.click(screen.getByRole('button', { name: 'Додати в кошик' }));
    const put = calls.find((request) => request.method === 'PUT')!;
    expect(await put.clone().json()).toEqual({ quantity: 4 });
  });

  it('is disabled when out of stock', () => {
    mockServer(() => json(200, cart()));
    renderWithProviders(
      <AddToCart product={product()} live={{ ...live, stock: 0 }} />,
      {
        preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
      },
    );
    expect(
      screen.getByRole('button', { name: 'Немає в наявності' }),
    ).toBeDisabled();
  });
});
