import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { DI_TOKEN, THROTTLE } from '#common/constants/index.js';
import { emailTracker, skipUnlessPerEmail } from './email-tracker.js';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [DI_TOKEN.REDIS_CLIENT],
      useFactory: (redis: Redis) => ({
        throttlers: [
          {
            name: THROTTLE.DEFAULT.name,
            ttl: THROTTLE.DEFAULT.ttl,
            limit: THROTTLE.DEFAULT.limit,
          },
          {
            name: THROTTLE.LOGIN_PER_EMAIL.name,
            ttl: THROTTLE.LOGIN_PER_EMAIL.ttl,
            limit: THROTTLE.LOGIN_PER_EMAIL.limit,
            getTracker: emailTracker,
            skipIf: skipUnlessPerEmail,
          },
        ],
        storage: new RedisThrottlerStorage(redis),
        errorMessage: 'Too many requests, please try again later',
      }),
    }),
  ],
  exports: [ThrottlerModule],
})
export class RateLimitModule {}
