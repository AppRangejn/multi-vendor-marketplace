import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { RouteErrorPage } from './RouteErrorPage';

function Broken(): never {
  throw new Error('boom');
}

const renderRoute = (route: Parameters<typeof createMemoryRouter>[0][number]) =>
  render(
    <RouterProvider
      router={createMemoryRouter(
        [{ path: '/', errorElement: <RouteErrorPage />, ...route }],
        { initialEntries: ['/'] },
      )}
    />,
  );

describe('RouteErrorPage', () => {
  it('asks to reload when a page from an old deploy cannot be loaded', async () => {
    renderRoute({
      lazy: () =>
        Promise.reject(
          new TypeError(
            'Failed to fetch dynamically imported module: /assets/AdminSellersPage-old.js',
          ),
        ),
    });
    expect(
      await screen.findByRole('heading', { name: 'Вийшла нова версія сайту' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Оновити сторінку' }),
    ).toBeInTheDocument();
  });

  it('shows a Ukrainian fallback instead of crashing on a render error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderRoute({ element: <Broken /> });
    expect(
      await screen.findByRole('heading', { name: 'Щось пішло не так' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'На головну' })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
