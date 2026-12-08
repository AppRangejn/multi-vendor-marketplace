import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { DI_TOKEN } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { RedisLockService } from './redis-lock.service.js';

@Global()
@Module({
  providers: [
    {
      provide: DI_TOKEN.REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new Redis(config.get('REDIS_URL', { infer: true }), {
          maxRetriesPerRequest: 3,
        }),
    },
    RedisLockService,
  ],
  exports: [DI_TOKEN.REDIS_CLIENT, RedisLockService],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(DI_TOKEN.REDIS_CLIENT) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status !== 'end') await this.redis.quit();
  }
}
