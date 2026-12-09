import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLE, type Role } from '@/constants/roles';
import { createAppStore } from '@/store';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { routes } from './index';

vi.mock('@/pages/admin/AdminSellersPage', () => ({
  AdminSellersPage: () => {
    throw new Error('render failed');
  },
}));

const visit = (path: string, roles: Role[]) => {
  const store = createAppStore(authState(AUTH_STATUS.AUTHENTICATED, roles));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return router;
};

describe('routes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['/admin/categories', [ROLE.ADMIN], 'Категорії'],
    ['/seller/finance', [ROLE.CUSTOMER, ROLE.SELLER], 'Фінанси'],
    ['/account/disputes', [ROLE.CUSTOMER], 'Спори'],
  ])('loads the %s page on demand', async (path, roles, heading) => {
    mockServer(() =>
      json(200, { items: [], meta: { total: 0, limit: 20, offset: 0 } }),
    );
    visit(path, roles);
    expect(
      await screen.findByRole('heading', { level: 1, name: heading }),
    ).toBeInTheDocument();
  });

  it('keeps guarding lazy pages by role', async () => {
    mockServer(() => json(200, {}));
    const router = visit('/seller/finance', [ROLE.CUSTOMER]);
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/seller/apply'),
    );
  });

  it('keeps the header when a page crashes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockServer(() => json(200, {}));
    visit('/admin/sellers', [ROLE.ADMIN]);
    expect(
      await screen.findByRole('heading', { name: 'Щось пішло не так' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Marketplace')).toBeInTheDocument();
  });
});
