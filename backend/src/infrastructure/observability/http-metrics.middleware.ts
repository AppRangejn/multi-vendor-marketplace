import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  METRIC_LABEL as L,
  OPS_ROUTE,
  UNMATCHED_ROUTE,
} from '#common/constants/index.js';
import { MetricsService } from './metrics.service.js';

const OPS_PATHS = new Set(Object.values(OPS_ROUTE).map((route) => `/${route}`));

const routeLabel = (req: Request): string => {
  const routePath = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof routePath !== 'string' || routePath.includes('*'))
    return UNMATCHED_ROUTE;
  return `${req.baseUrl}${routePath}`;
};

@Injectable()
export class HttpMetricsMiddleware implements NestMiddleware {
  constructor(private readonly metrics: MetricsService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const path = req.originalUrl.split('?', 1)[0];
    if (OPS_PATHS.has(path)) return next();

    const stopTimer = this.metrics.httpRequestDuration.startTimer();
    res.once('finish', () => {
      stopTimer({
        [L.METHOD]: req.method,
        [L.ROUTE]: routeLabel(req),
        [L.STATUS]: res.statusCode,
      });
    });
    next();
  }
}
