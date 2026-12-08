import { useContext, useEffect, useRef } from 'react';
import type { WsChannel, WsServerEvent } from '@/constants/realtime';
import type {
  ChannelListener,
  RealtimeMessage,
  VersionedSnapshot,
} from '@/types/realtime';
import { RealtimeContext } from './context';

export function useLiveChannel<
  TSnapshot = VersionedSnapshot,
  TData = Record<string, unknown>,
>(
  channel: WsChannel,
  id: string | null | undefined,
  listener: ChannelListener<TSnapshot, TData>,
): void {
  const client = useContext(RealtimeContext);
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });

  useEffect(() => {
    if (!client || !id) return;
    return client.subscribe(
      { channel, id },
      {
        onSnapshot: (snapshot) =>
          latest.current.onSnapshot?.(snapshot as TSnapshot),
        onUpdate: (message) =>
          latest.current.onUpdate?.(message as RealtimeMessage<TData>),
        onError: (error) => latest.current.onError?.(error),
      },
    );
  }, [client, channel, id]);
}

export function useRealtimeEvent<TData = Record<string, unknown>>(
  event: WsServerEvent,
  handler: (message: RealtimeMessage<TData>) => void,
): void {
  const client = useContext(RealtimeContext);
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });

  useEffect(() => {
    if (!client) return;
    return client.on(event, (message) =>
      latest.current(message as RealtimeMessage<TData>),
    );
  }, [client, event]);
}
