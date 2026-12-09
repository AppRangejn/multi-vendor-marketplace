import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_MESSAGES, VALIDATION_MESSAGES } from '@/constants/messages';
import { ROLE } from '@/constants/roles';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { sellerProduct } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { SellerProduct } from '@/types/seller';
import { AdminProductsPage } from './AdminProductsPage';

const LAMP = '11111111-1111-4111-8111-111111111111';
const CHAIR = '66666666-6666-4666-8666-666666666666';

function serve(failApprove?: () => Response) {
  let items: SellerProduct[] = [
    sellerProduct({ status: 'PENDING_MODERATION' }),
    sellerProduct({
      id: CHAIR,
      title: 'Стілець',
      status: 'PENDING_MODERATION',
    }),
  ];
  const calls = mockServer(async (request) => {
    const { pathname, searchParams } = new URL(request.url);
    const match = pathname.match(/products\/([\w-]+)\/(approve|reject)$/);
    if (match) {
      if (match[2] === 'approve' && failApprove) return failApprove();
      const [, id, action] = match;
      const body =
        action === 'reject'
          ? ((await request.clone().json()) as { note: string })
          : null;
      items = items.map((item) =>
        item.id === id
          ? {
              ...item,
              status: action === 'approve' ? 'ACTIVE' : 'REJECTED',
              moderationNote: body?.note ?? null,
            }
          : item,
      );
      return json(
        200,
        items.find((item) => item.id === id),
      );
    }
    const filtered = items.filter(
      (item) => item.status === searchParams.get('status'),
    );
    return json(200, {
      items: filtered,
      meta: { total: filtered.length, limit: 20, offset: 0 },
    });
  });
  return calls;
}

const renderModeration = () =>
  renderWithProviders(<AdminProductsPage />, {
    preloadedState: authState(AUTH_STATUS.AUTHENTICATED, [ROLE.ADMIN]),
  });

const rowOf = async (title: string) =>
  (await screen.findByText(title)).closest('tr')!;

describe('AdminProductsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('publishes a product and moves it to the active tab', async () => {
    const calls = serve();
    renderModeration();
    const user = userEvent.setup();

    await user.click(
      within(await rowOf('Лампа')).getByRole('button', {
        name: 'Опублікувати',
      }),
    );

    await waitFor(() => expect(screen.queryByText('Лампа')).toBeNull());
    expect(
      calls.some((request) =>
        request.url.endsWith(`/admin/products/${LAMP}/approve`),
      ),
    ).toBe(true);
    await user.click(screen.getByRole('tab', { name: 'Опубліковано' }));
    expect(await screen.findByRole('link', { name: 'Лампа' })).toHaveAttribute(
      'href',
      `/products/${LAMP}`,
    );
  });

  it('requires a note to reject and shows it to the seller', async () => {
    const calls = serve();
    renderModeration();
    const user = userEvent.setup();

    await user.click(
      within(await rowOf('Стілець')).getByRole('button', {
        name: 'Відхилити',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Відхилити' }));
    expect(
      await within(dialog).findByText(VALIDATION_MESSAGES.REQUIRED),
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText('Коментар для продавця'),
      'Додайте фото',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Відхилити' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const reject = calls.find((request) =>
      request.url.endsWith(`/admin/products/${CHAIR}/reject`),
    )!;
    expect(await reject.json()).toEqual({ note: 'Додайте фото' });
    await user.click(screen.getByRole('tab', { name: 'Відхилено' }));
    expect(await screen.findByText('Додайте фото')).toBeInTheDocument();
  });

  it('explains why the product could not be published', async () => {
    serve(() =>
      json(403, {
        statusCode: 403,
        code: 'SELF_MODERATION_FORBIDDEN',
        message: 'Cannot moderate own product',
      }),
    );
    renderModeration();
    await userEvent.setup().click(
      within(await rowOf('Лампа')).getByRole('button', {
        name: 'Опублікувати',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERROR_MESSAGES.SELF_MODERATION_FORBIDDEN!,
    );
  });
});
