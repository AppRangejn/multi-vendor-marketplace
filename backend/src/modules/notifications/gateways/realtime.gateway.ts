import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Namespace, Socket } from 'socket.io';
import {
  ERROR_CODE,
  type ErrorCode,
  ROLE,
  type SessionsRevokedPayload,
  WS_CHANNEL,
  WS_CLIENT_EVENT,
  WS_INTERNAL_EVENT,
  WS_LIMITS,
  WS_NAMESPACE,
  WS_ROOM,
  WS_SERVER_EVENT,
  type WsChannel,
} from '#common/constants/index.js';
import { AppException } from '#common/exceptions/app.exception.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import type { OwnedRealtimePush } from '#infrastructure/realtime/realtime.publisher.js';
import { extractBearerToken } from '#modules/auth/guards/jwt-auth.guard.js';
import {
  type AccessSession,
  TokenService,
} from '#modules/auth/services/token.service.js';
import { RealtimeSnapshotsService } from '../services/realtime-snapshots.service.js';

interface SocketData {
  user?: AuthUser;
  session?: AccessSession;
  boundUserId?: string;
  sessionTimer?: ReturnType<typeof setTimeout>;
  subscriptions: Set<string>;
}

type RealtimeSocket = Socket<
  Record<string, never>,
  Record<string, (payload: object) => void>,
  Record<string, never>,
  SocketData
>;

interface Subscription {
  channel: WsChannel;
  id: string;
}

export type SubscriptionAck =
  | { ok: true; room: string; snapshot?: object; serverTime: string }
  | { ok: false; error: { code: ErrorCode; message: string } };

const CHANNELS = new Set<string>(Object.values(WS_CHANNEL));

const roomOf = ({ channel, id }: Subscription) =>
  channel === WS_CHANNEL.AUCTION ? WS_ROOM.auction(id) : WS_ROOM.product(id);

const parseSubscription = (body: unknown): Subscription | undefined => {
  const candidate = body as Partial<Subscription> | null;
  if (
    typeof candidate?.channel !== 'string' ||
    !CHANNELS.has(candidate.channel) ||
    typeof candidate.id !== 'string' ||
    !isUUID(candidate.id)
  ) {
    return undefined;
  }
  return { channel: candidate.channel, id: candidate.id };
};

export type AuthenticationAck =
  | { ok: true; userId: string; expiresAt: string; serverTime: string }
  | { ok: false; error: { code: ErrorCode; message: string } };

const MAX_TIMER_DELAY_MS = 2_147_483_647;

const failure = (
  code: ErrorCode,
  message: string,
): { ok: false; error: { code: ErrorCode; message: string } } => ({
  ok: false,
  error: { code, message },
});

const INVALID_SUBSCRIPTION = failure(
  ERROR_CODE.VALIDATION_FAILED,
  'Expected { channel: "product" | "auction", id: uuid }',
);

@WebSocketGateway({ namespace: WS_NAMESPACE })
export class RealtimeGateway
  implements
    OnGatewayInit<Namespace>,
    OnGatewayConnection<RealtimeSocket>,
    OnGatewayDisconnect<RealtimeSocket>
{
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly tokens: TokenService,
    private readonly snapshots: RealtimeSnapshotsService,
    private readonly metrics: MetricsService,
  ) {}

  afterInit(namespace: Namespace): void {
    namespace.on(WS_INTERNAL_EVENT.SESSIONS_REVOKED, (payload: unknown) =>
      this.onSessionsRevoked(namespace, payload),
    );
    namespace.on(WS_INTERNAL_EVENT.OWNED_PUSH, (push: OwnedRealtimePush) =>
      this.onOwnedPush(namespace, push),
    );
    namespace.use((socket: RealtimeSocket, next) => {
      this.authenticate(socket).then(
        () => next(),
        (error: unknown) => next(this.handshakeError(error)),
      );
    });
  }

  async handleConnection(socket: RealtimeSocket): Promise<void> {
    this.metrics.wsConnections.inc();
    const { session } = socket.data;
    if (session) await this.startSession(socket, session);
  }

  handleDisconnect(socket: RealtimeSocket): void {
    this.metrics.wsConnections.dec();
    clearTimeout(socket.data.sessionTimer);
    socket.data.sessionTimer = undefined;
  }

  @SubscribeMessage(WS_CLIENT_EVENT.AUTHENTICATE)
  async reauthenticate(
    @ConnectedSocket() socket: RealtimeSocket,
    @MessageBody() body: unknown,
  ): Promise<AuthenticationAck> {
    const token = (body as { token?: unknown } | null)?.token;
    if (typeof token !== 'string' || token.length === 0) {
      return failure(
        ERROR_CODE.VALIDATION_FAILED,
        'Expected { token: string }',
      );
    }
    let session: AccessSession;
    try {
      session = await this.tokens.verifyAccessSession(token);
    } catch (error) {
      return failure(
        error instanceof AppException ? error.code : ERROR_CODE.UNAUTHORIZED,
        'Access token is invalid or expired',
      );
    }
    const bound = socket.data.boundUserId;
    if (bound && bound !== session.user.id) {
      return failure(
        ERROR_CODE.FORBIDDEN,
        'A connection cannot switch to another user, reconnect instead',
      );
    }
    if (!(await this.startSession(socket, session))) {
      return failure(
        ERROR_CODE.CONFLICT,
        'Superseded by a newer authentication or the connection closed',
      );
    }
    return {
      ok: true,
      userId: session.user.id,
      expiresAt: session.expiresAt.toISOString(),
      serverTime: new Date().toISOString(),
    };
  }

  @SubscribeMessage(WS_CLIENT_EVENT.SUBSCRIBE)
  async subscribe(
    @ConnectedSocket() socket: RealtimeSocket,
    @MessageBody() body: unknown,
  ): Promise<SubscriptionAck> {
    const subscription = parseSubscription(body);
    if (!subscription) return INVALID_SUBSCRIPTION;
    const room = roomOf(subscription);
    const { subscriptions } = socket.data;
    if (
      !subscriptions.has(room) &&
      subscriptions.size >= WS_LIMITS.MAX_SUBSCRIPTIONS
    ) {
      return failure(
        ERROR_CODE.SUBSCRIPTION_LIMIT_EXCEEDED,
        `At most ${WS_LIMITS.MAX_SUBSCRIPTIONS} subscriptions per connection`,
      );
    }

    await socket.join(room);
    subscriptions.add(room);
    try {
      const snapshot = await this.snapshots.snapshot(
        subscription.channel,
        subscription.id,
        socket.data.user?.id,
      );
      return { ok: true, room, snapshot, serverTime: new Date().toISOString() };
    } catch (error) {
      await socket.leave(room);
      subscriptions.delete(room);
      if (error instanceof AppException) {
        return failure(error.code, error.message);
      }
      this.logger.error({ err: error, room }, 'Realtime snapshot failed');
      return failure(ERROR_CODE.INTERNAL, 'Snapshot is unavailable');
    }
  }

  @SubscribeMessage(WS_CLIENT_EVENT.UNSUBSCRIBE)
  async unsubscribe(
    @ConnectedSocket() socket: RealtimeSocket,
    @MessageBody() body: unknown,
  ): Promise<SubscriptionAck> {
    const subscription = parseSubscription(body);
    if (!subscription) return INVALID_SUBSCRIPTION;
    const room = roomOf(subscription);
    await socket.leave(room);
    socket.data.subscriptions.delete(room);
    return { ok: true, room, serverTime: new Date().toISOString() };
  }

  private async authenticate(socket: RealtimeSocket): Promise<void> {
    socket.data.subscriptions = new Set();
    const { auth, headers } = socket.handshake;
    const fromAuth = (auth as { token?: unknown }).token;
    const token =
      typeof fromAuth === 'string' && fromAuth.length > 0
        ? fromAuth
        : extractBearerToken(headers.authorization);
    if (!token) return;
    const session = await this.tokens.verifyAccessSession(token);
    socket.data.session = session;
    socket.data.user = session.user;
    socket.data.boundUserId = session.user.id;
  }

  private async startSession(
    socket: RealtimeSocket,
    session: AccessSession,
  ): Promise<boolean> {
    const { user } = session;
    socket.data.boundUserId = user.id;
    socket.data.session = session;
    socket.data.user = user;
    clearTimeout(socket.data.sessionTimer);
    socket.data.sessionTimer = undefined;
    const current = () => socket.connected && socket.data.session === session;

    await socket.join(WS_ROOM.user(user.id));
    if (!current()) return false;
    if (user.roles.includes(ROLE.SELLER)) {
      await socket.join(WS_ROOM.seller(user.id));
    } else {
      await socket.leave(WS_ROOM.seller(user.id));
    }
    if (!current()) return false;
    this.armSessionTimer(socket, session);
    return true;
  }

  private armSessionTimer(
    socket: RealtimeSocket,
    session: AccessSession,
  ): void {
    const remaining = session.expiresAt.getTime() - Date.now();
    socket.data.sessionTimer = setTimeout(
      () => this.onSessionTimer(socket, session),
      Math.min(Math.max(remaining, 0), MAX_TIMER_DELAY_MS),
    );
  }

  private onSessionTimer(socket: RealtimeSocket, session: AccessSession): void {
    socket.data.sessionTimer = undefined;
    if (!socket.connected || socket.data.session !== session) return;
    if (session.expiresAt.getTime() - Date.now() > 0) {
      this.armSessionTimer(socket, session);
      return;
    }
    void this.expireSession(socket, session);
  }

  private onOwnedPush(namespace: Namespace, push: OwnedRealtimePush): void {
    const recipients = new Set<string>();
    for (const room of push.rooms) {
      for (const id of namespace.adapter.rooms.get(room) ?? []) {
        recipients.add(id);
      }
    }
    for (const id of recipients) {
      const socket = namespace.sockets.get(id) as RealtimeSocket | undefined;
      if (!socket) continue;
      const isMine =
        push.ownerId !== null && socket.data.user?.id === push.ownerId;
      socket.emit(push.event, {
        ...push.message,
        data: { ...push.message.data, isMine },
      });
    }
  }

  private onSessionsRevoked(namespace: Namespace, payload: unknown): void {
    const { userId, revokedBefore } = (payload ??
      {}) as Partial<SessionsRevokedPayload>;
    const cutoff = new Date(revokedBefore ?? Number.NaN).getTime();
    if (typeof userId !== 'string' || Number.isNaN(cutoff)) return;
    for (const socket of namespace.sockets.values() as Iterable<RealtimeSocket>) {
      const { session } = socket.data;
      if (session?.user.id !== userId) continue;
      if (session.issuedAt.getTime() >= cutoff) continue;
      clearTimeout(socket.data.sessionTimer);
      socket.data.sessionTimer = undefined;
      void this.leavePrivateRooms(socket, session);
    }
  }

  private async leavePrivateRooms(
    socket: RealtimeSocket,
    session: AccessSession,
  ): Promise<boolean> {
    const { user } = session;
    socket.data.session = undefined;
    socket.data.user = undefined;
    const stillSignedOut = () =>
      socket.connected && socket.data.session === undefined;

    await socket.leave(WS_ROOM.user(user.id));
    if (!stillSignedOut()) return false;
    await socket.leave(WS_ROOM.seller(user.id));
    return stillSignedOut();
  }

  private async expireSession(
    socket: RealtimeSocket,
    session: AccessSession,
  ): Promise<void> {
    if (!(await this.leavePrivateRooms(socket, session))) return;
    socket.emit(WS_SERVER_EVENT.SESSION_EXPIRED, {
      code: ERROR_CODE.ACCESS_TOKEN_INVALID,
      expiredAt: session.expiresAt.toISOString(),
    });
  }

  private handshakeError(error: unknown): Error {
    const code =
      error instanceof AppException ? error.code : ERROR_CODE.UNAUTHORIZED;
    return Object.assign(new Error('Unauthorized'), { data: { code } });
  }
}
