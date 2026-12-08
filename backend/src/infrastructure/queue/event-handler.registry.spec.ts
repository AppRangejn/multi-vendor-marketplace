import { DOMAIN_EVENT, QUEUE } from '#common/constants/index.js';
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

  it('refuses two handlers with the same consumer name', () => {
    const registry = new EventHandlerRegistry();
    registry.register(handler());
    expect(() => registry.register(handler())).toThrow(/Duplicate/);
  });
});
