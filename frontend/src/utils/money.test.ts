import { describe, expect, it } from 'vitest';
import {
  formatMajorCompact,
  formatMoney,
  parseMajor,
  toMajor,
  toMinor,
} from './money';

describe('money', () => {
  it('converts between hryvnias and kopiykas', () => {
    expect(toMinor(12.345)).toBe(1235);
    expect(toMajor(1235)).toBe(12.35);
  });

  it('formats minor units as UAH', () => {
    expect(formatMoney(250000).replace(/\s/g, ' ')).toBe('2 500 ₴');
    expect(formatMoney(1050).replace(/\s/g, ' ')).toBe('10,5 ₴');
  });

  it('parses hryvnia input with a comma or a dot', () => {
    expect(parseMajor('1234,50')).toBe(1234.5);
    expect(parseMajor('1234.50')).toBe(1234.5);
    expect(parseMajor(' 1 234,5 ')).toBe(1234.5);
    expect(parseMajor('1\u00a0234')).toBe(1234);
    expect(parseMajor('')).toBeNaN();
    expect(parseMajor('1,2,3')).toBeNaN();
    expect(parseMajor('abc')).toBeNaN();
  });

  it('formats chart axis values compactly', () => {
    const plain = (major: number) =>
      formatMajorCompact(major).replace(/\s/g, ' ');
    expect(plain(0)).toBe('0 ₴');
    expect(plain(8942)).toBe('8,9 тис. ₴');
    expect(plain(2_500_000)).toBe('2,5 млн ₴');
  });
});
