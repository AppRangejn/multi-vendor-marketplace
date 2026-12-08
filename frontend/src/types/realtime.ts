import type { NotificationKind, WsChannel } from '@/constants/realtime';

export interface RealtimeMessage<TData = Record<string, unknown>> {
  id: string;
  type: string;
  version: number;
  occurredAt: string;
  data: TData;
}

export interface RealtimeFailure {
  code: string;
  message: string;
}

export type SubscriptionAck =
  | { ok: true; room: string; snapshot?: VersionedSnapshot; serverTime: string }
  | { ok: false; error: RealtimeFailure };

export type AuthenticationAck =
  | { ok: true; userId: string; expiresAt: string; serverTime: string }
  | { ok: false; error: RealtimeFailure };

export interface VersionedSnapshot {
  version: number;
  [key: string]: unknown;
}

export interface ChannelListener<
  TSnapshot = VersionedSnapshot,
  TData = Record<string, unknown>,
> {
  onSnapshot?: (snapshot: TSnapshot) => void;
  onUpdate?: (message: RealtimeMessage<TData>) => void;
  onError?: (error: RealtimeFailure) => void;
}

export interface ChannelKey {
  channel: WsChannel;
  id: string;
}

export interface ProductLiveData {
  productId: string;
  status?: string;
  stock?: number;
  price?: number | null;
  available: boolean;
}

export interface NotificationData {
  kind: NotificationKind;
  rolesChanged?: boolean;
  [key: string]: unknown;
}
