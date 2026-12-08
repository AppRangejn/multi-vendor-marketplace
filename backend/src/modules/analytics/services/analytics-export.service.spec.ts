import { csvCell, toCsv } from './analytics-export.service.js';

describe('CSV export', () => {
  it('quotes separators and neutralises spreadsheet formulas', () => {
    expect(csvCell('Plain')).toBe('Plain');
    expect(csvCell('Tea, "fine"')).toBe('"Tea, ""fine"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
  });

  it('writes a header and one CRLF row per seller', () => {
    const csv = toCsv([
      {
        sellerId: 's-1',
        storeName: 'Shop',
        ordersCount: 2,
        unitsSold: 3,
        grossAmount: 1_000,
        refundedAmount: 100,
        netAmount: 900,
        commissionAmount: 90,
        sellerEarnings: 810,
      },
    ]);
    expect(csv).toBe(
      'sellerId,storeName,ordersCount,unitsSold,grossAmount,refundedAmount,netAmount,commissionAmount,sellerEarnings\r\n' +
        's-1,Shop,2,3,1000,100,900,90,810\r\n',
    );
  });
});
