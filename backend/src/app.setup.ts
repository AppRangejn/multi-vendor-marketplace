import { type INestApplication, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { Application } from 'express';
import helmet from 'helmet';
import {
  API_DEFAULT_VERSION,
  API_PREFIX,
  HEADER,
  OPS_ROUTE,
  SWAGGER_PATH,
} from '#common/constants/index.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { Env } from '#config/env.schema.js';
import { RedisIoAdapter } from '#infrastructure/realtime/redis-io.adapter.js';

export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  const proxyHops = config.get('TRUST_PROXY_HOPS', { infer: true });
  if (proxyHops > 0) {
    (app.getHttpAdapter().getInstance() as Application).set(
      'trust proxy',
      proxyHops,
    );
  }
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    exposedHeaders: [HEADER.CORRELATION_ID],
  });
  app.setGlobalPrefix(API_PREFIX, { exclude: Object.values(OPS_ROUTE) });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: API_DEFAULT_VERSION,
  });
  app.useWebSocketAdapter(new RedisIoAdapter(app));
  app.enableShutdownHooks();
}

export function setupSwagger(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Multi-Vendor Marketplace API')
      .setVersion(API_DEFAULT_VERSION)
      .addBearerAuth()
      .build(),
    { extraModels: [ApiErrorResponseDto] },
  );
  SwaggerModule.setup(SWAGGER_PATH, app, document);
}
