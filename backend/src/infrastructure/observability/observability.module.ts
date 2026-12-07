import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  Global,
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClsModule, ClsService } from 'nestjs-cls';
import { LoggerModule } from 'nestjs-pino';
import {
  CORRELATION_ID_MAX_LENGTH,
  HEADER,
  OPS_ROUTE,
} from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { HttpMetricsMiddleware } from './http-metrics.middleware.js';
import { MetricsService } from './metrics.service.js';

const OPS_PATHS = new Set(Object.values(OPS_ROUTE).map((route) => `/${route}`));

export const resolveCorrelationId = (req: IncomingMessage): string => {
  const header = req.headers[HEADER.CORRELATION_ID];
  return typeof header === 'string' &&
    header.length > 0 &&
    header.length <= CORRELATION_ID_MAX_LENGTH
    ? header
    : randomUUID();
};

@Global()
@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: {
        mount: true,
        generateId: true,
        idGenerator: resolveCorrelationId,
        setup: (
          cls: ClsService,
          _req: IncomingMessage,
          res: ServerResponse,
        ) => {
          res.setHeader(HEADER.CORRELATION_ID, cls.getId());
        },
      },
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService, ClsService],
      useFactory: (config: ConfigService<Env, true>, cls: ClsService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          transport: config.get('LOG_PRETTY', { infer: true })
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
          genReqId: (req) =>
            cls.isActive() ? cls.getId() : resolveCorrelationId(req),
          mixin: () => (cls.isActive() ? { correlationId: cls.getId() } : {}),
          customLogLevel: (_req, res, err) =>
            err || res.statusCode >= 500
              ? 'error'
              : res.statusCode >= 400
                ? 'warn'
                : 'info',
          serializers: {
            req: (req: { method: string; url: string }) => ({
              method: req.method,
              url: req.url,
            }),
            res: (res: { statusCode: number }) => ({
              statusCode: res.statusCode,
            }),
          },
          redact: ['req.headers.authorization', 'req.headers.cookie'],
          autoLogging: { ignore: (req) => OPS_PATHS.has(req.url ?? '') },
        },
      }),
    }),
  ],
  providers: [MetricsService, HttpMetricsMiddleware],
  exports: [MetricsService],
})
export class ObservabilityModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HttpMetricsMiddleware).forRoutes('*path');
  }
}
