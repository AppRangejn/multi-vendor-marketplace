import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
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

  const opsServer = startOpsServer(port, app.get(MetricsService), () =>
    prisma.isReachable(),
  );
  process.once('SIGTERM', () => opsServer.close());
  logger.log(`Worker started, ops server on :${port}`, 'Bootstrap');
}

await bootstrap();
