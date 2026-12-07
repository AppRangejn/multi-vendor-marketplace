import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { OPS_ROUTE } from '#common/constants/index.js';
import { Public } from '#common/decorators/public.decorator.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';

@ApiTags('health')
@Public()
@Controller({ path: OPS_ROUTE.HEALTH, version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database', this.prisma),
    ]);
  }
}
