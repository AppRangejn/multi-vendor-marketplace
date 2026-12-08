import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import type { Redis } from 'ioredis';
import { DI_TOKEN } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { startOpsServer } from '#infrastructure/observability/ops-server.js';
import { WorkerModule } from './worker.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });
  const logger = app.get(Logger);
  app.useLogger(logger);
  app.enableShutdownHooks();

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const prisma = app.get(PrismaService);
  const port = config.get('WORKER_METRICS_PORT', { infer: true });

  const redis = app.get<Redis>(DI_TOKEN.REDIS_CLIENT);
  const isHealthy = async () =>
    (await prisma.isReachable()) &&
    (await redis.ping().then(
      () => true,
      () => false,
    ));

  const opsServer = startOpsServer(port, app.get(MetricsService), isHealthy);
  process.once('SIGTERM', () => opsServer.close());
  logger.log(`Worker started, ops server on :${port}`, 'Bootstrap');
}

await bootstrap();
