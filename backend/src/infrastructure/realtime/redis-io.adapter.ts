import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Redis } from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';
import { DI_TOKEN, WS_LIMITS } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';

export class RedisIoAdapter extends IoAdapter {
  private readonly clients: Redis[] = [];

  constructor(private readonly app: INestApplication) {
    super(app);
  }

  override createIOServer(
    port: number | undefined,
    options?: ServerOptions,
  ): Server {
    const config = this.app.get<ConfigService<Env, true>>(ConfigService);
    const redis = this.app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
    const server = super.createIOServer(port, {
      ...options,
      cors: {
        origin: config.get('CORS_ORIGINS', { infer: true }),
        credentials: true,
      },
      pingInterval: WS_LIMITS.PING_INTERVAL_MS,
      pingTimeout: WS_LIMITS.PING_TIMEOUT_MS,
      maxHttpBufferSize: WS_LIMITS.MAX_PAYLOAD_BYTES,
      serveClient: false,
    } as ServerOptions);
    const publisher = redis.duplicate();
    const subscriber = redis.duplicate();
    this.clients.push(publisher, subscriber);
    server.adapter(createAdapter(publisher, subscriber));
    return server;
  }

  override async dispose(): Promise<void> {
    await super.dispose();
    await Promise.all(
      this.clients
        .splice(0)
        .filter((client) => client.status !== 'end')
        .map((client) => client.quit()),
    );
  }
}
