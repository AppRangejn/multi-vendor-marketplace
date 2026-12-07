import { Controller, Get, Header, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Registry } from 'prom-client';
import { OPS_ROUTE } from '#common/constants/index.js';
import { Public } from '#common/decorators/public.decorator.js';
import { MetricsService } from './metrics.service.js';

@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller({ path: OPS_ROUTE.METRICS, version: VERSION_NEUTRAL })
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @Header('Content-Type', Registry.PROMETHEUS_CONTENT_TYPE)
  render(): Promise<string> {
    return this.metrics.render();
  }
}
