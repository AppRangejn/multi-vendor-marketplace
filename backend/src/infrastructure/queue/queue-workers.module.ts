import { Module, type OnModuleInit } from '@nestjs/common';
import { EventHandlerRegistry } from './event-handler.registry.js';
import { FailedJobsRedriveJob } from './failed-jobs-redrive.job.js';
import { QueueWorkersService } from './queue-workers.service.js';

@Module({
  providers: [QueueWorkersService, FailedJobsRedriveJob],
  exports: [QueueWorkersService, FailedJobsRedriveJob],
})
export class QueueWorkersModule implements OnModuleInit {
  constructor(
    private readonly registry: EventHandlerRegistry,
    private readonly redrive: FailedJobsRedriveJob,
  ) {}

  onModuleInit(): void {
    this.registry.registerJob(this.redrive);
  }
}
