import { Inject, Injectable } from '@nestjs/common';
import type { Emitter } from '@socket.io/redis-emitter';
import {
  DI_TOKEN,
  METRIC_LABEL,
  type SessionsRevokedPayload,
  WS_INTERNAL_EVENT,
  type WsServerEvent,
} from '#common/constants/index.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';

export interface RealtimeMessage<TData = Record<string, unknown>> {
  id: string;
  type: string;
  version: number;
  occurredAt: string;
  data: TData;
}

export interface RealtimePush {
  rooms: readonly string[];
  event: WsServerEvent;
  message: RealtimeMessage;
  ownerId?: string | null;
}

export interface OwnedRealtimePush {
  rooms: string[];
  event: WsServerEvent;
  message: RealtimeMessage;
  ownerId: string | null;
}

@Injectable()
export class RealtimePublisher {
  constructor(
    @Inject(DI_TOKEN.SOCKET_EMITTER) private readonly emitter: Emitter,
    private readonly metrics: MetricsService,
  ) {}

  publish(pushes: readonly RealtimePush[]): void {
    for (const { rooms, event, message, ownerId } of pushes) {
      if (rooms.length === 0) continue;
      if (ownerId === undefined) {
        this.emitter.to([...rooms]).emit(event, message);
      } else {
        const owned: OwnedRealtimePush = {
          rooms: [...rooms],
          event,
          message,
          ownerId,
        };
        this.emitter.serverSideEmit(WS_INTERNAL_EVENT.OWNED_PUSH, owned);
      }
      this.metrics.realtimeMessages.inc({ [METRIC_LABEL.EVENT]: event });
    }
  }

  revokeSessions(userId: string, revokedBefore: Date): void {
    const payload: SessionsRevokedPayload = {
      userId,
      revokedBefore: revokedBefore.toISOString(),
    };
    this.emitter.serverSideEmit(WS_INTERNAL_EVENT.SESSIONS_REVOKED, payload);
  }
}
