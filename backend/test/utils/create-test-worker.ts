import type { DomainEventHandler } from '../../src/common/types/domain-event.interface.js';
import { Test, type TestingModule } from '@nestjs/testing';
import { EventHandlerRegistry } from '../../src/infrastructure/queue/event-handler.registry.js';
import { WorkerModule } from '../../src/worker.module.js';

export async function createTestWorker(
  handlers: DomainEventHandler[] = [],
  beforeInit?: (moduleRef: TestingModule) => Promise<void>,
): Promise<TestingModule> {
  const moduleRef = await Test.createTestingModule({
    imports: [WorkerModule],
  }).compile();
  moduleRef.useLogger(false);

  const registry = moduleRef.get(EventHandlerRegistry);
  for (const handler of handlers) registry.register(handler);

  await beforeInit?.(moduleRef);
  await moduleRef.init();
  return moduleRef;
}
