import type { RealtimeClient } from '@/realtime/client';
import type { ChannelKey, ChannelListener } from '@/types/realtime';

export function fakeRealtime() {
  const channels = new Map<string, Set<ChannelListener>>();
  const client = {
    subscribe: (key: ChannelKey, listener: ChannelListener) => {
      const id = `${key.channel}:${key.id}`;
      const set = channels.get(id) ?? new Set();
      set.add(listener);
      channels.set(id, set);
      return () => set.delete(listener);
    },
    on: () => () => undefined,
  };
  const each = (id: string, fn: (listener: ChannelListener) => void) => {
    for (const listener of channels.get(id) ?? []) fn(listener);
  };
  return {
    client: client as unknown as RealtimeClient,
    subscribers: (id: string) => channels.get(id)?.size ?? 0,
    snapshot: (
      id: string,
      snapshot: { version: number; [key: string]: unknown },
    ) => each(id, (listener) => listener.onSnapshot?.(snapshot)),
    update: (id: string, version: number, data: Record<string, unknown>) =>
      each(id, (listener) =>
        listener.onUpdate?.({
          id: `m-${version}`,
          type: 't',
          version,
          occurredAt: '',
          data,
        }),
      ),
    fail: (id: string) =>
      each(id, (listener) =>
        listener.onError?.({ code: 'NOT_FOUND', message: 'gone' }),
      ),
  };
}
