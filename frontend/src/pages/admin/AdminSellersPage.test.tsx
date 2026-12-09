import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { AdminSellerApplication } from '@/types/admin';
import { AdminSellersPage } from './AdminSellersPage';

const application = (
  overrides: Partial<AdminSellerApplication> = {},
): AdminSellerApplication => ({
  userId: 'u1',
  storeName: 'Світло',
  description: 'Лампи та світильники',
  status: 'PENDING',
  rejectReason: null,
  reviewedAt: null,
  reviewedById: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  user: { id: 'u1', email: 'light@shop.test', name: 'Олена' },
  ...overrides,
});

function serve() {
  const state = {
    items: [
      application(),
      application({
        userId: 'u2',
        storeName: 'Меблі',
        user: { id: 'u2', email: 'm@shop.test', name: 'Ігор' },
      }),
    ],
  };
  const calls = mockServer(async (request) => {
    const { pathname, searchParams } = new URL(request.url);
    const match = pathname.match(/applications\/(\w+)\/(approve|reject)$/);
    if (match) {
      const [, userId, action] = match;
      const body =
        action === 'reject'
          ? ((await request.clone().json()) as { reason: string })
          : null;
      state.items = state.items.map((item) =>
        item.userId === userId
          ? {
              ...item,
              status: action === 'approve' ? 'APPROVED' : 'REJECTED',
              rejectReason: body?.reason ?? null,
            }
          : item,
      );
      return json(
        200,
        state.items.find((item) => item.userId === userId),
      );
    }
    const items = state.items.filter(
      (item) => item.status === searchParams.get('status'),
    );
    return json(200, {
      items,
      meta: { total: items.length, limit: 20, offset: 0 },
    });
  });
  return calls;
}

describe('AdminSellersPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('approves one application and rejects another with a reason', async () => {
    const calls = serve();
    renderWithProviders(<AdminSellersPage />, {
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED, ['ADMIN']),
    });
    const user = userEvent.setup();

    const light = (await screen.findByText('Світло')).closest(
      'tr',
    ) as HTMLElement;
    expect(within(light).getByText('light@shop.test')).toBeInTheDocument();
    await user.click(within(light).getByRole('button', { name: 'Схвалити' }));
    expect(await screen.findByText('Меблі')).toBeInTheDocument();
    await screen.findByRole('table');
    expect(screen.queryByText('Світло')).toBeNull();

    const furniture = screen.getByText('Меблі').closest('tr') as HTMLElement;
    await user.click(
      within(furniture).getByRole('button', { name: 'Відхилити' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Відхилити' }));
    expect(
      await within(dialog).findByText('Обов’язкове поле'),
    ).toBeInTheDocument();
    await user.type(
      within(dialog).getByLabelText('Причина'),
      'Немає документів',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Відхилити' }));
    expect(await screen.findByText('Заявок немає.')).toBeInTheDocument();

    const rejected = calls.find((call) => call.url.endsWith('/u2/reject'));
    expect(await rejected?.clone().json()).toEqual({
      reason: 'Немає документів',
    });

    await user.click(screen.getByRole('tab', { name: 'Відхилено' }));
    expect(await screen.findByText('Немає документів')).toBeInTheDocument();
  });
});
