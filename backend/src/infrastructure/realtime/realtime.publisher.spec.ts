import type { Emitter } from '@socket.io/redis-emitter';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { RealtimePublisher } from './realtime.publisher.js';

const message = {
  id: 'evt-1',
  type: 'auction.bid_placed',
  version: 2,
  occurredAt: '2026-12-10T12:00:00.000Z',
  data: { currentPrice: 100 },
};

function setup() {
  const emit = vi.fn();
  const emitter = {
    to: vi.fn(() => ({ emit })),
    serverSideEmit: vi.fn(),
  };
  const metrics = { realtimeMessages: { inc: vi.fn() } };
  const publisher = new RealtimePublisher(
    emitter as unknown as Emitter,
    metrics as unknown as MetricsService,
  );
  return { publisher, emitter, emit };
}

describe('RealtimePublisher', () => {
  it('broadcasts plain pushes to their rooms', () => {
    const { publisher, emitter, emit } = setup();
    publisher.publish([
      { rooms: ['auction:1'], event: 'auction.updated', message },
    ]);
    expect(emitter.to).toHaveBeenCalledWith(['auction:1']);
    expect(emit).toHaveBeenCalledWith('auction.updated', message);
    expect(emitter.serverSideEmit).not.toHaveBeenCalled();
  });

  it('hands owned pushes to the gateways for per-viewer delivery', () => {
    const { publisher, emitter } = setup();
    publisher.publish([
      {
        rooms: ['auction:1', 'seller:s'],
        event: 'auction.updated',
        message,
        ownerId: null,
      },
    ]);
    expect(emitter.to).not.toHaveBeenCalled();
    expect(emitter.serverSideEmit).toHaveBeenCalledWith('internal:owned-push', {
      rooms: ['auction:1', 'seller:s'],
      event: 'auction.updated',
      message,
      ownerId: null,
    });
  });
});
