import { DOMAIN_EVENT, JOB, QUEUE } from '#common/constants/index.js';
import type { DomainEventHandler } from '#common/types/domain-event.interface.js';
import { EventHandlerRegistry } from './event-handler.registry.js';

const handler = (
  overrides: Partial<DomainEventHandler> = {},
): DomainEventHandler => ({
  consumer: 'notifications.seller',
  queue: QUEUE.NOTIFICATIONS,
  events: [DOMAIN_EVENT.SELLER_APPROVED, DOMAIN_EVENT.SELLER_REJECTED],
  handle: vi.fn(),
  ...overrides,
});

describe('EventHandlerRegistry', () => {
  it('returns handlers by queue and event type', () => {
    const registry = new EventHandlerRegistry();
    const sellers = handler();
    const disputes = handler({
      consumer: 'notifications.dispute',
      events: [DOMAIN_EVENT.DISPUTE_OPENED],
    });
    registry.register(sellers);
    registry.register(disputes);

    expect(registry.queues()).toEqual([QUEUE.NOTIFICATIONS]);
    expect(
      registry.handlersFor(QUEUE.NOTIFICATIONS, DOMAIN_EVENT.SELLER_REJECTED),
    ).toEqual([sellers]);
    expect(
      registry.handlersFor(QUEUE.SEARCH_SYNC, DOMAIN_EVENT.SELLER_REJECTED),
    ).toEqual([]);
  });

  it('refuses a handler for an event that is not routed to its queue', () => {
    const registry = new EventHandlerRegistry();
    expect(() =>
      registry.register(
        handler({
          queue: QUEUE.SEARCH_SYNC,
          events: [DOMAIN_EVENT.SELLER_REJECTED],
        }),
      ),
    ).toThrow(/not routed/);
  });

  it('lists routes that have no consumer', () => {
    const registry = new EventHandlerRegistry();
    registry.register(handler());
    const unconsumed = registry.unconsumedRoutes();
    expect(unconsumed).toContainEqual({
      type: DOMAIN_EVENT.DISPUTE_OPENED,
      queue: QUEUE.NOTIFICATIONS,
    });
    expect(unconsumed).not.toContainEqual({
      type: DOMAIN_EVENT.SELLER_APPROVED,
      queue: QUEUE.NOTIFICATIONS,
    });
  });

  it('refuses two handlers with the same consumer name', () => {
    const registry = new EventHandlerRegistry();
    registry.register(handler());
    expect(() => registry.register(handler())).toThrow(/Duplicate/);
  });

  describe('scheduled jobs', () => {
    const job = (
      queue: (typeof QUEUE)[keyof typeof QUEUE] = QUEUE.PAYMENTS,
    ) => ({
      name: JOB.PAYMENT_TIMEOUT_SWEEP,
      queue,
      everyMs: 60_000,
      run: vi.fn(),
    });

    it('registers jobs on their queue and exposes it for workers', () => {
      const registry = new EventHandlerRegistry();
      const sweep = job();
      registry.register(handler());
      registry.registerJob(sweep);

      expect(registry.queues()).toEqual([QUEUE.NOTIFICATIONS, QUEUE.PAYMENTS]);
      expect(registry.jobFor(QUEUE.PAYMENTS, JOB.PAYMENT_TIMEOUT_SWEEP)).toBe(
        sweep,
      );
      expect(registry.jobFor(QUEUE.ORDERS, JOB.PAYMENT_TIMEOUT_SWEEP)).toBe(
        undefined,
      );
    });

    it('rejects jobs on the wrong queue and duplicates', () => {
      const registry = new EventHandlerRegistry();
      expect(() => registry.registerJob(job(QUEUE.ORDERS))).toThrow(
        /must run on queue/,
      );
      registry.registerJob(job());
      expect(() => registry.registerJob(job())).toThrow(/Duplicate/);
    });
  });
});
