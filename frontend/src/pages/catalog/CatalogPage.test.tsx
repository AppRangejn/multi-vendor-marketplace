import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { catalogPage, categories, product } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import { CatalogPage } from './CatalogPage';

function serve(items = [product()]) {
  return mockServer((request) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/categories')) return json(200, categories());
    return json(200, catalogPage(items));
  });
}

const catalogCalls = (calls: Request[]) =>
  calls
    .map((request) => new URL(request.url))
    .filter((url) => url.pathname.endsWith('/products'));

const renderCatalog = (route = '/') =>
  renderWithProviders(<CatalogPage />, {
    route,
    preloadedState: authState(AUTH_STATUS.ANONYMOUS),
  });

describe('CatalogPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders products with price and stock', async () => {
    serve();
    renderCatalog();
    const card = (
      await screen.findByRole('heading', { name: 'Лампа' })
    ).closest('a')!;
    expect(card).toHaveAttribute(
      'href',
      '/products/11111111-1111-4111-8111-111111111111',
    );
    expect(within(card).getByText(/2\s500/)).toBeInTheDocument();
    expect(within(card).getByText('В наявності')).toBeInTheDocument();
    expect(screen.getByText('Знайдено товарів: 1')).toBeInTheDocument();
  });

  it('sends URL filters to the API', async () => {
    const calls = serve();
    renderCatalog('/?q=lamp&inStock=true&minPrice=1000&page=2');
    await screen.findByRole('heading', { name: 'Лампа' });
    const params = catalogCalls(calls)[0].searchParams;
    expect(Object.fromEntries(params)).toEqual({
      q: 'lamp',
      inStock: 'true',
      minPrice: '1000',
      limit: '20',
      offset: '20',
    });
  });

  it('applies a filter and resets to the first page', async () => {
    const calls = serve();
    renderCatalog('/?page=3');
    await screen.findByRole('heading', { name: 'Лампа' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Фільтри/ }));
    await user.click(
      await screen.findByRole('switch', { name: /Тільки в наявності/ }),
    );
    await vi.waitFor(() => {
      const last = catalogCalls(calls).at(-1)!.searchParams;
      expect(last.get('inStock')).toBe('true');
      expect(last.get('offset')).toBe('0');
    });
  });

  it('shows an empty state', async () => {
    serve([]);
    renderCatalog();
    expect(await screen.findByText('Нічого не знайдено')).toBeInTheDocument();
  });
});
