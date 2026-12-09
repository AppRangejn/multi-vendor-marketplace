import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { CategoryNode } from '@/types/catalog';
import { AdminCategoriesPage } from './AdminCategoriesPage';

const node = (
  id: string,
  name: string,
  parentId: string | null,
  children: CategoryNode[] = [],
): CategoryNode => ({
  id,
  name,
  slug: id,
  parentId,
  children,
});

describe('AdminCategoriesPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds a subcategory and explains why a category cannot be deleted', async () => {
    let tree = [node('home', 'Дім', null, [node('lamps', 'Лампи', 'home')])];
    const calls = mockServer(async (request) => {
      const { pathname } = new URL(request.url);
      if (request.method === 'POST') {
        const body = (await request.clone().json()) as {
          name: string;
          parentId: string;
        };
        tree = [
          {
            ...tree[0],
            children: [
              ...tree[0].children,
              node('chairs', body.name, body.parentId),
            ],
          },
        ];
        return json(201, node('chairs', body.name, body.parentId));
      }
      if (request.method === 'DELETE' && pathname.endsWith('/home')) {
        return json(409, {
          statusCode: 409,
          code: 'CATEGORY_HAS_CHILDREN',
          message: 'has children',
        });
      }
      return json(200, tree);
    });
    renderWithProviders(<AdminCategoriesPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
    });
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', {
        name: 'Додати підкатегорію в «Дім»',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Назва'), 'Стільці');
    await user.click(within(dialog).getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText('Стільці')).toBeInTheDocument();
    const created = calls.find((call) => call.method === 'POST');
    expect(await created?.clone().json()).toEqual({
      name: 'Стільці',
      parentId: 'home',
    });

    await user.click(screen.getByRole('button', { name: 'Видалити «Дім»' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Видалити',
      }),
    );
    expect(
      await screen.findByText('Спочатку видаліть або перенесіть підкатегорії.'),
    ).toBeInTheDocument();
  });

  it('does not offer a parent that would create a cycle', async () => {
    mockServer(() =>
      json(200, [
        node('home', 'Дім', null, [node('lamps', 'Лампи', 'home')]),
        node('garden', 'Сад', null),
      ]),
    );
    renderWithProviders(<AdminCategoriesPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
    });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Редагувати «Дім»' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByLabelText('Батьківська категорія'));
    const options = (await screen.findAllByRole('option')).map(
      (option) => option.textContent,
    );
    expect(options).toEqual(['Без батьківської', 'Сад']);
  });
});
