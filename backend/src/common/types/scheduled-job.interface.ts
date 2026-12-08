import type { JobName, QueueName } from '#common/constants/index.js';

export interface ScheduledJob {
  readonly name: JobName;
  readonly queue: QueueName;
  readonly everyMs: number;
  run(): Promise<void>;
}
