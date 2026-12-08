import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CONNECTION_STATUS } from '@/constants/realtime';
import { renderWithProviders } from '@/test/render';
import { ConnectionStatusBanner } from './ConnectionStatusBanner';

describe('ConnectionStatusBanner', () => {
  it('is shown only while reconnecting', () => {
    renderWithProviders(<ConnectionStatusBanner />, {
      preloadedState: { realtime: { status: CONNECTION_STATUS.CONNECTED } },
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('warns the user about a lost connection', () => {
    renderWithProviders(<ConnectionStatusBanner />, {
      preloadedState: { realtime: { status: CONNECTION_STATUS.RECONNECTING } },
    });
    expect(screen.getByRole('status')).toHaveTextContent('З’єднання втрачено');
  });
});
