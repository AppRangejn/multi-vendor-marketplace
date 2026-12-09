import { describe, expect, it } from 'vitest';
import { formatMoney, toMajor, toMinor } from './money';

describe('money', () => {
  it('converts between hryvnias and kopiykas', () => {
    expect(toMinor(12.345)).toBe(1235);
    expect(toMajor(1235)).toBe(12.35);
  });

  it('formats minor units as UAH', () => {
    expect(formatMoney(250000).replace(/\s/g, ' ')).toBe('2 500 ₴');
    expect(formatMoney(1050).replace(/\s/g, ' ')).toBe('10,5 ₴');
  });
});
