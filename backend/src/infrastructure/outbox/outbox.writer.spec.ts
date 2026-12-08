import type { ClsService } from 'nestjs-cls';
import { AGGREGATE, DOMAIN_EVENT } from '#common/constants/index.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { OutboxWriter } from './outbox.writer.js';

function setup(active = true) {
  const createMany = vi.fn();
  const tx = {
    outboxEvent: { createMany },
  } as unknown as PrismaTransactionClient;
  const cls = {
    isActive: () => active,
    getId: () => 'corr-1',
  } as unknown as ClsService;
  return { writer: new OutboxWriter(cls), tx, createMany };
}

const event = {
  type: DOMAIN_EVENT.PRODUCT_UPDATED,
  aggregateType: AGGREGATE.PRODUCT,
  aggregateId: 'product-1',
  aggregateVersion: 3,
  payload: { price: 1000 },
};

describe('OutboxWriter', () => {
  it('writes events through the given transaction with the correlation id', async () => {
    const { writer, tx, createMany } = setup();
    await writer.append(tx, [event, { ...event, aggregateVersion: undefined }]);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          eventType: 'product.updated',
          aggregateType: 'product',
          aggregateId: 'product-1',
          aggregateVersion: 3,
          payload: { price: 1000 },
          correlationId: 'corr-1',
        },
        expect.objectContaining({ aggregateVersion: 1 }),
      ],
    });
  });

  it('stores a null correlation id outside a request context', async () => {
    const { writer, tx, createMany } = setup(false);
    await writer.append(tx, event);
    expect(createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ correlationId: null })],
    });
  });

  it('skips the write for an empty list', async () => {
    const { writer, tx, createMany } = setup();
    await writer.append(tx, []);
    expect(createMany).not.toHaveBeenCalled();
  });
});
