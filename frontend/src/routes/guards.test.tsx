import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { renderWithProviders } from '@/test/render';
import { authState } from '@/test/session';
import { GuestOnly } from './GuestOnly';
import { RequireAuth } from './RequireAuth';

function LoginProbe() {
  const location = useLocation();
  return <p>login from {(location.state as { from?: string } | null)?.from}</p>;
}

const tree = (
  <Routes>
    <Route path="/" element={<p>home</p>} />
    <Route path="/login" element={<LoginProbe />} />
    <Route
      path="/guest"
      element={
        <GuestOnly>
          <p>guest page</p>
        </GuestOnly>
      }
    />
    <Route
      path="/account"
      element={
        <RequireAuth>
          <p>account</p>
        </RequireAuth>
      }
    />
    <Route path="/apply" element={<p>apply</p>} />
    <Route
      path="/seller"
      element={
        <RequireAuth
          roles={['SELLER']}
          fallback={<Navigate to="/apply" replace />}
        >
          <p>seller</p>
        </RequireAuth>
      }
    />
    <Route
      path="/admin"
      element={
        <RequireAuth roles={['ADMIN']}>
          <p>admin</p>
        </RequireAuth>
      }
    />
  </Routes>
);

describe('route guards', () => {
  it('waits while the session is being restored', () => {
    renderWithProviders(tree, {
      route: '/account',
      preloadedState: authState(AUTH_STATUS.UNKNOWN),
    });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('sends guests to login and remembers where they were going', () => {
    renderWithProviders(tree, {
      route: '/account?tab=orders',
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    });
    expect(
      screen.getByText('login from /account?tab=orders'),
    ).toBeInTheDocument();
  });

  it('lets authenticated users in', () => {
    renderWithProviders(tree, {
      route: '/account',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    expect(screen.getByText('account')).toBeInTheDocument();
  });

  it('shows forbidden when the role is missing', () => {
    renderWithProviders(tree, {
      route: '/admin',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
        'CUSTOMER',
        'SELLER',
      ]),
    });
    expect(
      screen.getByRole('heading', { name: 'Немає доступу' }),
    ).toBeInTheDocument();
  });

  it('allows a user with the required role', () => {
    renderWithProviders(tree, {
      route: '/admin',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [
        'CUSTOMER',
        'ADMIN',
      ]),
    });
    expect(screen.getByText('admin')).toBeInTheDocument();
  });

  it('redirects signed-in users away from guest pages', () => {
    renderWithProviders(tree, {
      route: '/guest',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    });
    expect(screen.getByText('home')).toBeInTheDocument();
  });

  it('uses the fallback instead of the forbidden page when one is given', () => {
    renderWithProviders(tree, {
      route: '/seller',
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['CUSTOMER']),
    });
    expect(screen.getByText('apply')).toBeInTheDocument();
  });
});
