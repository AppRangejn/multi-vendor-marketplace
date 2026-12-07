import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { NODE_ENV } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { AppModule } from './app.module.js';
import { configureApp, setupSwagger } from './app.setup.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  if (config.get('NODE_ENV', { infer: true }) !== NODE_ENV.PRODUCTION)
    setupSwagger(app);

  await app.listen(config.get('API_PORT', { infer: true }));
}

await bootstrap();
