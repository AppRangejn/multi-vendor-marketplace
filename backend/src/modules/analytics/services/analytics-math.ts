import { ANALYTICS_RULES, ERROR_CODE } from '#common/constants/index.js';
import { BusinessRuleException } from '#common/exceptions/app.exception.js';
import type {
  Period,
  SalesTotals,
} from '../repositories/analytics.repository.js';

const DAY_MS = 86_400_000;

export const toDay = (date: Date): string => date.toISOString().slice(0, 10);

export const shiftDay = (day: string, days: number): string =>
  toDay(new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS));

export const daysBetween = (period: Period): number =>
  Math.round(
    (Date.parse(`${period.to}T00:00:00Z`) -
      Date.parse(`${period.from}T00:00:00Z`)) /
      DAY_MS,
  ) + 1;

const isRealDay = (day: string): boolean => {
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && toDay(parsed) === day;
};

export function resolvePeriod(
  query: { from?: string; to?: string },
  now = new Date(),
): Period {
  const to = query.to ?? toDay(now);
  const from =
    query.from ?? shiftDay(to, -(ANALYTICS_RULES.DEFAULT_PERIOD_DAYS - 1));
  if (!isRealDay(from) || !isRealDay(to)) {
    throw new BusinessRuleException(
      ERROR_CODE.INVALID_PERIOD,
      'from and to must be real calendar days',
    );
  }
  const period = { from, to };
  const length = daysBetween(period);
  if (length < 1 || length > ANALYTICS_RULES.MAX_PERIOD_DAYS) {
    throw new BusinessRuleException(
      ERROR_CODE.INVALID_PERIOD,
      `The period must span 1 to ${ANALYTICS_RULES.MAX_PERIOD_DAYS} days`,
      period,
    );
  }
  return period;
}

export function trailingWindows(
  days: number,
  now = new Date(),
): { current: Period; previous: Period } {
  const to = toDay(now);
  const from = shiftDay(to, -(days - 1));
  return {
    current: { from, to },
    previous: { from: shiftDay(from, -days), to: shiftDay(from, -1) },
  };
}

export const ratio = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : 0;

export const percentChange = (
  current: number,
  previous: number,
): number | null =>
  previous === 0
    ? null
    : Math.round(((current - previous) / Math.abs(previous)) * 10_000) / 100;

export const withNet = <T extends SalesTotals>(totals: T) => ({
  ...totals,
  netAmount: totals.grossAmount - totals.refundedAmount,
});
