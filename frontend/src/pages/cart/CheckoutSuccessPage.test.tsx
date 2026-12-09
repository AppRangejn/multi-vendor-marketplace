import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { order } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { authState } from '@/test/session';
import { CheckoutSuccessPage } from './CheckoutSuccessPage';

describe('CheckoutSuccessPage', () => {
  it('sends a direct visit without an order to the order list', () => {
    renderWithProviders(
      <Routes>
        <Route path="/checkout/success" element={<CheckoutSuccessPage />} />
        <Route path="/account/orders" element={<p>orders</p>} />
      </Routes>,
      {
        route: '/checkout/success',
        preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
      },
    );
    expect(screen.getByText('orders')).toBeInTheDocument();
  });

  it('summarises a split order and links to it', () => {
    renderWithProviders(<CheckoutSuccessPage />, {
      route: {
        pathname: '/checkout/success',
        state: { order: order(), sellers: ['Світло', 'Меблі'] },
      },
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    expect(screen.getByText(/Світло, Меблі/)).toBeInTheDocument();
    expect(screen.getByText(/90\s₴/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Переглянути замовлення' }),
    ).toHaveAttribute('href', '/account/orders/order-1');
  });
});
