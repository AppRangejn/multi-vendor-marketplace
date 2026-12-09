import type { Socket } from 'socket.io-client';
import { API_TAG_TYPES } from '@/constants/api';
import {
  CONNECTION_STATUS,
  type ConnectionStatus,
  NOTIFICATION_KIND,
  WS_AUTH_ERROR_CODES,
  WS_CHANNEL,
  WS_CLIENT_EVENT,
  WS_LIMITS,
  WS_SERVER_EVENT,
  type WsChannel,
  type WsServerEvent,
} from '@/constants/realtime';
import type { AppStore } from '@/store';
import { authApi } from '@/store/api/auth.api';
import { baseApi } from '@/store/api/base.api';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { connectionChanged } from '@/store/slices/realtime.slice';
import type {
  AuthenticationAck,
  ChannelKey,
  ChannelListener,
  NotificationData,
  RealtimeMessage,
  SubscriptionAck,
} from '@/types/realtime';
import { MessageFilter } from './message-filter';

export type SocketFactory = (
  auth: (cb: (data: object) => void) => void,
) => Socket;

type EventHandler = (message: RealtimeMessage) => void;

interface ChannelEntry extends ChannelKey {
  listeners: Set<ChannelListener>;
}

const keyOf = ({ channel, id }: ChannelKey) => `${channel}:${id}`;

const CHANNEL_OF_EVENT: Partial<Record<WsServerEvent, WsChannel>> = {
  [WS_SERVER_EVENT.STOCK_UPDATED]: WS_CHANNEL.PRODUCT,
  [WS_SERVER_EVENT.AUCTION_UPDATED]: WS_CHANNEL.AUCTION,
};

const isMessage = (value: unknown): value is RealtimeMessage =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as RealtimeMessage).id === 'string' &&
  typeof (value as RealtimeMessage).version === 'number' &&
  typeof (value as RealtimeMessage).data === 'object';

export class RealtimeClient {
  private socket: Socket | null = null;
  private readonly channels = new Map<string, ChannelEntry>();
  private readonly handlers = new Map<WsServerEvent, Set<EventHandler>>();
  private readonly filter = new MessageFilter(WS_LIMITS.SEEN_MESSAGES);
  private userId: string | null | undefined;
  private token: string | null = null;
  private connectedOnce = false;
  private unsubscribeStore: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly store: AppStore;
  private readonly createSocket: SocketFactory;

  constructor(store: AppStore, createSocket: SocketFactory) {
    this.store = store;
    this.createSocket = createSocket;
  }

  start(): void {
    if (this.unsubscribeStore) return;
    this.unsubscribeStore = this.store.subscribe(() => this.syncSession());
    this.syncSession();
  }

  stop(): void {
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    this.closeSocket();
    this.userId = undefined;
    this.token = null;
    this.setStatus(CONNECTION_STATUS.IDLE);
  }

  subscribe(key: ChannelKey, listener: ChannelListener): () => void {
    const roomKey = keyOf(key);
    let entry = this.channels.get(roomKey);
    if (!entry) {
      entry = { ...key, listeners: new Set() };
      this.channels.set(roomKey, entry);
    }
    entry.listeners.add(listener);
    if (this.socket?.connected) void this.join(entry, listener);
    return () => this.release(roomKey, listener);
  }

  on(event: WsServerEvent, handler: EventHandler): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
    return () => set.delete(handler);
  }

  private syncSession(): void {
    const { auth } = this.store.getState();
    if (auth.status === AUTH_STATUS.UNKNOWN) return;
    const userId = auth.user?.id ?? null;
    const { accessToken } = auth;

    if (this.userId !== userId || !this.socket) {
      this.userId = userId;
      this.token = accessToken;
      this.openSocket();
      return;
    }
    if (accessToken !== this.token) {
      this.token = accessToken;
      if (accessToken && this.socket.connected)
        void this.reauthenticate(accessToken);
    }
  }

  private openSocket(): void {
    this.closeSocket();
    this.connectedOnce = false;
    const socket = this.createSocket((cb) => {
      const token = this.store.getState().auth.accessToken;
      cb(token ? { token } : {});
    });
    this.socket = socket;

    socket.on('connect', () => this.onConnect());
    socket.on('disconnect', (reason) => {
      this.setStatus(CONNECTION_STATUS.RECONNECTING);
      if (reason === 'io server disconnect') socket.connect();
    });
    socket.on(
      'connect_error',
      (error: Error & { data?: { code?: string } }) => {
        this.setStatus(CONNECTION_STATUS.RECONNECTING);
        if (WS_AUTH_ERROR_CODES.has(error.data?.code ?? '')) {
          void this.recoverSession(socket);
        } else if (!socket.active) {
          this.retryLater(socket);
        }
      },
    );
    socket.on(
      WS_SERVER_EVENT.SESSION_EXPIRED,
      () => void this.refreshSession(),
    );
    for (const event of Object.values(WS_SERVER_EVENT)) {
      if (event === WS_SERVER_EVENT.SESSION_EXPIRED) continue;
      socket.on(event, (payload: unknown) => this.dispatch(event, payload));
    }
    this.setStatus(CONNECTION_STATUS.CONNECTING);
    socket.connect();
  }

  private closeSocket(): void {
    clearTimeout(this.retryTimer);
    if (!this.socket) return;
    this.socket.removeAllListeners();
    this.socket.disconnect();
    this.socket = null;
  }

  private onConnect(): void {
    this.setStatus(CONNECTION_STATUS.CONNECTED);
    if (this.connectedOnce) {
      this.store.dispatch(baseApi.util.invalidateTags([...API_TAG_TYPES]));
    }
    this.connectedOnce = true;
    for (const entry of this.channels.values()) void this.join(entry);
  }

  private async join(
    entry: ChannelEntry,
    only?: ChannelListener,
  ): Promise<void> {
    const socket = this.socket;
    if (!socket) return;
    let ack: SubscriptionAck;
    try {
      ack = (await socket
        .timeout(WS_LIMITS.ACK_TIMEOUT_MS)
        .emitWithAck(WS_CLIENT_EVENT.SUBSCRIBE, {
          channel: entry.channel,
          id: entry.id,
        })) as SubscriptionAck;
    } catch {
      return;
    }
    const roomKey = keyOf(entry);
    if (this.channels.get(roomKey) !== entry) return;
    const targets = only ? [only] : [...entry.listeners];
    if (!ack.ok) {
      for (const listener of targets) listener.onError?.(ack.error);
      return;
    }
    const { snapshot } = ack;
    if (!snapshot) return;
    const fresh = this.filter.advance(roomKey, snapshot.version, {
      inclusive: true,
    });
    if (!fresh && !only) return;
    for (const listener of targets) {
      if (entry.listeners.has(listener)) listener.onSnapshot?.(snapshot);
    }
  }

  private release(roomKey: string, listener: ChannelListener): void {
    const entry = this.channels.get(roomKey);
    if (!entry) return;
    entry.listeners.delete(listener);
    if (entry.listeners.size > 0) return;
    this.channels.delete(roomKey);
    this.filter.forget(roomKey);
    if (this.socket?.connected) {
      this.socket.emit(WS_CLIENT_EVENT.UNSUBSCRIBE, {
        channel: entry.channel,
        id: entry.id,
      });
    }
  }

  private dispatch(event: WsServerEvent, payload: unknown): void {
    if (!isMessage(payload) || !this.filter.isFresh(`${event}:${payload.id}`))
      return;

    const channel = CHANNEL_OF_EVENT[event];
    const productId = (payload.data as { productId?: unknown }).productId;
    if (channel && typeof productId === 'string') {
      const roomKey = keyOf({ channel, id: productId });
      const entry = this.channels.get(roomKey);
      if (entry && this.filter.advance(roomKey, payload.version)) {
        for (const listener of [...entry.listeners])
          listener.onUpdate?.(payload);
      }
    }

    if (
      event === WS_SERVER_EVENT.NOTIFICATION &&
      (payload.data as Partial<NotificationData>).kind ===
        NOTIFICATION_KIND.SELLER_APPROVED
    ) {
      void this.refreshSession();
    }

    for (const handler of [...(this.handlers.get(event) ?? [])])
      handler(payload);
  }

  private async refreshSession(): Promise<string | null> {
    const result = await this.store.dispatch(
      authApi.endpoints.restoreSession.initiate(),
    );
    return 'data' in result && result.data ? result.data.accessToken : null;
  }

  private async recoverSession(socket: Socket): Promise<void> {
    if (this.store.getState().auth.accessToken) await this.refreshSession();
    if (this.socket === socket && !socket.connected) this.retryLater(socket);
  }

  private retryLater(socket: Socket): void {
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      if (this.socket === socket && !socket.connected) socket.connect();
    }, WS_LIMITS.RECONNECT_DELAY_MS);
  }

  private async reauthenticate(token: string): Promise<void> {
    const socket = this.socket;
    if (!socket) return;
    let ack: AuthenticationAck;
    try {
      ack = (await socket
        .timeout(WS_LIMITS.ACK_TIMEOUT_MS)
        .emitWithAck(WS_CLIENT_EVENT.AUTHENTICATE, {
          token,
        })) as AuthenticationAck;
    } catch {
      return;
    }
    if (ack.ok || this.socket !== socket) return;
    if (WS_AUTH_ERROR_CODES.has(ack.error.code)) {
      await this.refreshSession();
    } else if (ack.error.code === 'FORBIDDEN') {
      this.openSocket();
    }
  }

  private setStatus(status: ConnectionStatus): void {
    if (this.store.getState().realtime.status !== status) {
      this.store.dispatch(connectionChanged(status));
    }
  }
}
