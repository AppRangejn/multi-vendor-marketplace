import { CURRENCY, LOCALE, MINOR_UNITS } from '@/constants/money';

const formatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatMoney = (minor: number): string =>
  formatter.format(minor / MINOR_UNITS);

export const toMinor = (major: number): number =>
  Math.round(major * MINOR_UNITS);

export const toMajor = (minor: number): number => minor / MINOR_UNITS;
