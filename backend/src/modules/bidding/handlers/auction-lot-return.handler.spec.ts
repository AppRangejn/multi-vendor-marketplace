import { DOMAIN_EVENT } from '#common/constants/index.js';
import type { DomainEvent } from '#common/types/domain-event.interface.js';
import type { InboxService } from '#infrastructure/outbox/inbox.service.js';
import type { AuctionSchedulerService } from '../services/auction-scheduler.service.js';
import { AuctionLotReturnHandler } from './auction-lot-return.handler.js';

const refunded = (payload: Record<string, unknown>) =>
  ({
    id: 'event-1',
    type: DOMAIN_EVENT.SELLER_ORDER_REFUNDED,
    aggregateType: 'seller_order',
    aggregateId: 'so-1',
    aggregateVersion: 2,
    payload,
    correlationId: null,
    occurredAt: new Date().toISOString(),
  }) as DomainEvent<never>;

function setup() {
  const tx = { tx: true };
  const inbox = {
    processOnce: vi.fn(
      async (
        _consumer: string,
        _event: unknown,
        effect: (client: unknown) => Promise<void>,
      ) => {
        await effect(tx);
        return 'processed';
      },
    ),
  };
  const scheduler = { returnLot: vi.fn() };
  const handler = new AuctionLotReturnHandler(
    inbox as unknown as InboxService,
    scheduler as unknown as AuctionSchedulerService,
  );
  return { handler, inbox, scheduler, tx };
}

describe('AuctionLotReturnHandler', () => {
  it('returns restocked auction lots exactly once per event', async () => {
    const { handler, inbox, scheduler, tx } = setup();
    await handler.handle(
      refunded({
        restocked: true,
        items: [
          { productId: 'lot-1', isAuctionWin: true },
          { productId: 'p-1', isAuctionWin: false },
        ],
      }),
    );
    expect(inbox.processOnce).toHaveBeenCalledWith(
      handler.consumer,
      expect.objectContaining({ id: 'event-1' }),
      expect.any(Function),
    );
    expect(scheduler.returnLot).toHaveBeenCalledTimes(1);
    expect(scheduler.returnLot).toHaveBeenCalledWith(tx, 'lot-1');
  });

  it.each([
    [
      'the items stay with the buyer',
      { restocked: false, items: [{ productId: 'lot-1', isAuctionWin: true }] },
    ],
    [
      'no auction lot was refunded',
      { restocked: true, items: [{ productId: 'p-1', isAuctionWin: false }] },
    ],
  ])('does nothing when %s', async (_case, payload) => {
    const { handler, inbox, scheduler } = setup();
    await handler.handle(refunded(payload));
    expect(inbox.processOnce).not.toHaveBeenCalled();
    expect(scheduler.returnLot).not.toHaveBeenCalled();
  });
});
