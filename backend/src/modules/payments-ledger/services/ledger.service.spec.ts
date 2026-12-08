import type { LedgerRepository } from '../repositories/ledger.repository.js';
import { LedgerService } from './ledger.service.js';

function setup() {
  const repo = {
    append: vi.fn(),
    totalsByType: vi.fn().mockResolvedValue({
      SALE: 10_000,
      COMMISSION: -1_000,
      REFUND: -2_000,
      COMMISSION_REVERSAL: 200,
      PAYOUT: -5_000,
    }),
    sum: vi.fn().mockResolvedValueOnce(2_200).mockResolvedValueOnce(1_500),
  };
  return {
    service: new LedgerService(repo as unknown as LedgerRepository),
    repo,
  };
}

const tx = {} as never;

describe('LedgerService', () => {
  it('books a sale per item and the commission as a negative entry', async () => {
    const { service, repo } = setup();
    await service.recordSale(tx, {
      sellerId: 's1',
      sellerOrderId: 'so1',
      commissionAmount: 300,
      items: [
        { sellerOrderItemId: 'i1', amount: 2_000 },
        { sellerOrderItemId: 'i2', amount: 1_000 },
      ],
    });
    expect(
      repo.append.mock.calls[0][0].map(
        (e: { type: string; amount: number }) => [e.type, e.amount],
      ),
    ).toEqual([
      ['SALE', 2_000],
      ['SALE', 1_000],
      ['COMMISSION', -300],
    ]);
  });

  it('books refunds negative and commission reversals positive', async () => {
    const { service, repo } = setup();
    await service.recordRefund(tx, {
      sellerId: 's1',
      sellerOrderId: 'so1',
      items: [{ sellerOrderItemId: 'i1', amount: 1_000 }],
      commissionReversal: 100,
    });
    expect(
      repo.append.mock.calls[0][0].map(
        (e: { type: string; amount: number }) => [e.type, e.amount],
      ),
    ).toEqual([
      ['REFUND', -1_000],
      ['COMMISSION_REVERSAL', 100],
    ]);
  });

  it('summarises the seller balance', async () => {
    const { service } = setup();
    expect(await service.balance('s1')).toEqual({
      currency: 'UAH',
      grossSales: 10_000,
      commission: 800,
      refunds: 2_000,
      paidOut: 5_000,
      balance: 2_200,
      availableForPayout: 1_500,
      onHold: 700,
    });
  });
});
