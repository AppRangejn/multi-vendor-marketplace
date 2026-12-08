import { csvCell, reportRows, toCsv } from './analytics-export.service.js';

describe('CSV export', () => {
  it('quotes separators and neutralises spreadsheet formulas', () => {
    expect(csvCell('Plain')).toBe('Plain');
    expect(csvCell('Tea, "fine"')).toBe('"Tea, ""fine"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
  });

  it('writes every report section as rows of one CRLF table', () => {
    const totals = {
      ordersCount: 2,
      unitsSold: 3,
      grossAmount: 1_000,
      refundedAmount: 100,
      netAmount: 900,
      commissionAmount: 90,
    };
    const csv = toCsv(
      reportRows({
        generatedAt: '2026-12-08T00:00:00.000Z',
        summary: {
          period: { from: '2026-12-01', to: '2026-12-02' },
          sales: totals,
          platformRevenue: 90,
          funnel: {
            cartsCreated: 4,
            ordersPlaced: 2,
            ordersPaid: 2,
            cartToOrderRate: 0.5,
            paymentSuccessRate: 1,
          },
        },
        sellers: [
          {
            sellerId: 's-1',
            storeName: 'Shop',
            ...totals,
            sellerEarnings: 810,
          },
        ],
        topProducts: [
          {
            productId: 'p-1',
            sellerId: 's-1',
            title: 'Lamp',
            unitsSold: 3,
            grossAmount: 1_000,
          },
        ],
        daily: [{ day: '2026-12-01', ...totals }],
      }),
    );
    expect(csv.split('\r\n')).toEqual([
      'section,periodFrom,periodTo,day,sellerId,storeName,productId,title,ordersCount,unitsSold,grossAmount,refundedAmount,netAmount,commissionAmount,sellerEarnings,platformRevenue,cartsCreated,ordersPlaced,ordersPaid,cartToOrderRate,paymentSuccessRate',
      'summary,2026-12-01,2026-12-02,,,,,,2,3,1000,100,900,90,,90,4,2,2,0.5,1',
      'seller,,,,s-1,Shop,,,2,3,1000,100,900,90,810,,,,,,',
      'product,,,,s-1,,p-1,Lamp,,3,1000,,,,,,,,,,',
      'daily,,,2026-12-01,,,,,2,3,1000,100,900,90,,,,,,,',
      '',
    ]);
  });
});
