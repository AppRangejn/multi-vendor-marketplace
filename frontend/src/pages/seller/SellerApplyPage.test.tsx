import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { authResponse } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { json, mockServer } from '@/test/server';
import { authState } from '@/test/session';
import type { SellerApplication } from '@/types/seller';
import { SellerApplyPage } from './SellerApplyPage';

const application = (
  overrides: Partial<SellerApplication> = {},
): SellerApplication => ({
  userId: 'user-1',
  storeName: 'Світло',
  description: 'Лампи та світильники',
  status: 'PENDING',
  rejectReason: null,
  reviewedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const notFound = () =>
  json(404, { statusCode: 404, code: 'NOT_FOUND', message: 'No application' });

const renderApply = () =>
  renderWithProviders(<SellerApplyPage />, {
    preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
  });

describe('SellerApplyPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('submits a new application and shows that it is pending', async () => {
    let submitted: SellerApplication | null = null;
    const calls = mockServer(async (request) => {
      if (request.method === 'POST') {
        const body = (await request.clone().json()) as {
          storeName: string;
        };
        submitted = application({
          storeName: body.storeName,
          description: null,
        });
        return json(201, submitted);
      }
      return submitted ? json(200, submitted) : notFound();
    });
    renderApply();
    const user = userEvent.setup();

    await user.type(
      await screen.findByLabelText('Назва магазину'),
      '  Деревина  ',
    );
    await user.click(screen.getByRole('button', { name: 'Подати заявку' }));

    expect(
      await screen.findByText(/Заявку на магазин «Деревина» подано/),
    ).toBeInTheDocument();
    const post = calls.find((request) => request.method === 'POST')!;
    expect(await post.json()).toEqual({ storeName: 'Деревина' });
  });

  it('shows the reject reason and lets the user apply again', async () => {
    mockServer(() =>
      json(
        200,
        application({ status: 'REJECTED', rejectReason: 'Немає документів' }),
      ),
    );
    renderApply();
    expect(
      await screen.findByText(/Заявку відхилено: Немає документів/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Назва магазину')).toHaveValue('Світло');
  });

  it('refreshes the session to open the seller cabinet once approved', async () => {
    const seller = authResponse('seller-token');
    seller.user.roles = ['CUSTOMER', 'SELLER'];
    mockServer((request) =>
      request.url.endsWith('/auth/refresh')
        ? json(200, seller)
        : json(200, application({ status: 'APPROVED' })),
    );
    const { store } = renderApply();

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Оновити доступ' }));

    expect(
      await screen.findByRole('link', { name: 'До кабінету продавця' }),
    ).toHaveAttribute('href', '/seller');
    expect(store.getState().auth.accessToken).toBe('seller-token');
  });
});
