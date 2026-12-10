import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import {
  DI_TOKEN,
  THROTTLE_KEY_PREFIX,
} from '../../src/common/constants/index.js';

export async function resetThrottle(app: INestApplication): Promise<void> {
  const redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
  const throttled = await redis.keys(`${THROTTLE_KEY_PREFIX}:*`);
  if (throttled.length > 0) await redis.del(...throttled);
}

export async function createTestApp(
  extraControllers: Type[] = [],
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: extraControllers,
  }).compile();

  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  await resetThrottle(app);
  return app;
}
