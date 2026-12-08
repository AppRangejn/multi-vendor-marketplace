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
  WS_CHANNEL,
  WS_CLIENT_EVENT,
  WS_LIMITS,
  WS_NAMESPACE,
  WS_ROOM,
  type WsChannel,
} from '#common/constants/index.js';
import { AppException } from '#common/exceptions/app.exception.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { extractBearerToken } from '#modules/auth/guards/jwt-auth.guard.js';
import { TokenService } from '#modules/auth/services/token.service.js';
import { RealtimeSnapshotsService } from '../services/realtime-snapshots.service.js';

interface SocketData {
  user?: AuthUser;
  subscriptions: Set<string>;
}

type RealtimeSocket = Socket<
  Record<string, never>,
  Record<string, never>,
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

const failure = (code: ErrorCode, message: string): SubscriptionAck => ({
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
    namespace.use((socket: RealtimeSocket, next) => {
      this.authenticate(socket).then(
        () => next(),
        (error: unknown) => next(this.handshakeError(error)),
      );
    });
  }

  async handleConnection(socket: RealtimeSocket): Promise<void> {
    this.metrics.wsConnections.inc();
    const { user } = socket.data;
    if (!user) return;
    await socket.join(WS_ROOM.user(user.id));
    if (user.roles.includes(ROLE.SELLER)) {
      await socket.join(WS_ROOM.seller(user.id));
    }
  }

  handleDisconnect(): void {
    this.metrics.wsConnections.dec();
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
    if (token) socket.data.user = await this.tokens.verifyAccessToken(token);
  }

  private handshakeError(error: unknown): Error {
    const code =
      error instanceof AppException ? error.code : ERROR_CODE.UNAUTHORIZED;
    return Object.assign(new Error('Unauthorized'), { data: { code } });
  }
}
