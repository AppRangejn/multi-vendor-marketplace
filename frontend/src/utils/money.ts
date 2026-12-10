import { CURRENCY, LOCALE, MINOR_UNITS } from '@/constants/money';

const formatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const compactFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

export const formatMoney = (minor: number): string =>
  formatter.format(minor / MINOR_UNITS);

export const formatMajorCompact = (major: number): string =>
  compactFormatter.format(major);

export const toMinor = (major: number): number =>
  Math.round(major * MINOR_UNITS);

export const toMajor = (minor: number): number => minor / MINOR_UNITS;

export const parseMajor = (input: string): number => {
  const normalized = input.replace(/[\s  ]/g, '').replace(',', '.');
  return normalized === '' ? Number.NaN : Number(normalized);
};

export const moneyInput = (
  value: number,
  original: unknown,
): number | undefined => {
  if (original === '' || original === null || original === undefined) {
    return undefined;
  }
  return typeof original === 'string' ? parseMajor(original) : value;
};
