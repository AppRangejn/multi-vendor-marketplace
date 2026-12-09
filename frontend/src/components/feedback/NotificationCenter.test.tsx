import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeRealtime } from '@/test/fake-realtime';
import { renderWithProviders } from '@/test/render';
import { NotificationCenter } from './NotificationCenter';

describe('NotificationCenter', () => {
  it('shows an outbid toast that links to the lot', () => {
    const realtime = fakeRealtime();
    renderWithProviders(<NotificationCenter />, { realtime: realtime.client });
    act(() =>
      realtime.emit('notification', {
        id: 'n1',
        type: 'auction.bid_placed',
        version: 7,
        occurredAt: '',
        data: { kind: 'auction.outbid', productId: 'lot-1' },
      }),
    );
    expect(screen.getByText('Вашу ставку перебили.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'До лота' })).toHaveAttribute(
      'href',
      '/products/lot-1',
    );
  });

  it('ignores unknown notification kinds', () => {
    const realtime = fakeRealtime();
    renderWithProviders(<NotificationCenter />, { realtime: realtime.client });
    act(() =>
      realtime.emit('notification', {
        id: 'n2',
        type: 'x',
        version: 1,
        occurredAt: '',
        data: { kind: 'something.else' },
      }),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
