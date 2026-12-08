import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WS_CHANNEL, WS_SERVER_EVENT } from '@/constants/realtime';
import type { ChannelListener } from '@/types/realtime';
import type { RealtimeClient } from './client';
import { RealtimeContext } from './context';
import { useLiveChannel, useRealtimeEvent } from './hooks';

function fakeClient() {
  const listeners: ChannelListener[] = [];
  const unsubscribe = vi.fn();
  const off = vi.fn();
  const client = {
    subscribe: vi.fn((_key, listener: ChannelListener) => {
      listeners.push(listener);
      return unsubscribe;
    }),
    on: vi.fn(() => off),
  };
  return {
    client: client as unknown as RealtimeClient,
    raw: client,
    listeners,
    unsubscribe,
    off,
  };
}

function Stock({ id }: { id: string | null }) {
  const onSnapshot = vi.fn();
  useLiveChannel(WS_CHANNEL.PRODUCT, id, { onSnapshot });
  useRealtimeEvent(WS_SERVER_EVENT.NOTIFICATION, () => undefined);
  return <p>{id ?? 'none'}</p>;
}

describe('realtime hooks', () => {
  it('subscribes per id and cleans up on change and unmount', () => {
    const { client, raw, unsubscribe, off } = fakeClient();
    const view = (id: string | null) => (
      <RealtimeContext value={client}>
        <Stock id={id} />
      </RealtimeContext>
    );
    const { rerender, unmount } = render(view(null));
    expect(raw.subscribe).not.toHaveBeenCalled();
    rerender(view('a'));
    rerender(view('a'));
    expect(raw.subscribe).toHaveBeenCalledTimes(1);
    expect(raw.subscribe).toHaveBeenCalledWith(
      { channel: 'product', id: 'a' },
      expect.any(Object),
    );
    rerender(view('b'));
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
    expect(off).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('b')).toBeNull();
  });
});
