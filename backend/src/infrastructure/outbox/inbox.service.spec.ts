import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import { InboxService } from './inbox.service.js';

function setup(insertedCount: number) {
  const tx = {
    processedEvent: {
      createMany: vi.fn().mockResolvedValue({ count: insertedCount }),
    },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  return {
    inbox: new InboxService(prisma as unknown as PrismaService),
    tx,
  };
}

describe('InboxService', () => {
  it('runs the effect inside the transaction that records the event', async () => {
    const { inbox, tx } = setup(1);
    const effect = vi.fn();
    await expect(
      inbox.processOnce('consumer', { id: 'e1' }, effect),
    ).resolves.toBe('processed');
    expect(tx.processedEvent.createMany).toHaveBeenCalledWith({
      data: [{ consumer: 'consumer', eventId: 'e1' }],
      skipDuplicates: true,
    });
    expect(effect).toHaveBeenCalledWith(tx);
  });

  it('skips the effect for an already processed event', async () => {
    const { inbox } = setup(0);
    const effect = vi.fn();
    await expect(
      inbox.processOnce('consumer', { id: 'e1' }, effect),
    ).resolves.toBe('duplicate');
    expect(effect).not.toHaveBeenCalled();
  });
});
