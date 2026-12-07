import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AllExceptionsFilter } from '#common/filters/all-exceptions.filter.js';
import { createValidationPipe } from '#common/pipes/validation.pipe.js';
import { HealthModule } from '#infrastructure/health/health.module.js';
import { InfrastructureModule } from '#infrastructure/infrastructure.module.js';

@Module({
  imports: [InfrastructureModule, HealthModule],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
})
export class AppModule {}
