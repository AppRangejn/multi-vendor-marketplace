import { Global, Module } from '@nestjs/common';
import { Emitter } from '@socket.io/redis-emitter';
import type { Redis } from 'ioredis';
import { DI_TOKEN, WS_NAMESPACE } from '#common/constants/index.js';
import { RealtimePublisher } from './realtime.publisher.js';

@Global()
@Module({
  providers: [
    {
      provide: DI_TOKEN.SOCKET_EMITTER,
      inject: [DI_TOKEN.REDIS_CLIENT],
      useFactory: (redis: Redis) => new Emitter(redis).of(WS_NAMESPACE),
    },
    RealtimePublisher,
  ],
  exports: [RealtimePublisher],
})
export class RealtimePublisherModule {}
