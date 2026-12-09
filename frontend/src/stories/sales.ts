import type { DailySales, SalesChart, SalesTotals } from '@/types/seller';

const DAY_MS = 86_400_000;
const DAYS = 30;
const END = Date.parse('2026-12-09T00:00:00Z');

const totals = (netAmount: number): SalesTotals => ({
  ordersCount: Math.round(netAmount / 150000),
  unitsSold: Math.round(netAmount / 90000),
  grossAmount: netAmount,
  refundedAmount: 0,
  netAmount,
  commissionAmount: Math.round(netAmount / 10),
});

const series = (start: number, base: number, growth: number): DailySales[] =>
  Array.from({ length: DAYS }, (_, index) => ({
    day: new Date(start + index * DAY_MS).toISOString().slice(0, 10),
    ...totals(Math.round(base + growth * index + ((index * 37) % 11) * 4000)),
  }));

const sum = (days: DailySales[]) =>
  totals(days.reduce((total, day) => total + day.netAmount, 0));

export function salesChart(): SalesChart {
  const current = series(END - (DAYS - 1) * DAY_MS, 300000, 9000);
  const previous = series(END - (2 * DAYS - 1) * DAY_MS, 250000, 2000);
  const currentTotals = sum(current);
  const previousTotals = sum(previous);
  const change = (now: number, before: number) =>
    Math.round(((now - before) / before) * 1000) / 10;
  return {
    current: {
      period: { from: current[0].day, to: current[DAYS - 1].day },
      days: current,
      totals: currentTotals,
    },
    previous: {
      period: { from: previous[0].day, to: previous[DAYS - 1].day },
      days: previous,
      totals: previousTotals,
    },
    change: {
      netAmount: change(currentTotals.netAmount, previousTotals.netAmount),
      ordersCount: change(
        currentTotals.ordersCount,
        previousTotals.ordersCount,
      ),
      commissionAmount: change(
        currentTotals.commissionAmount,
        previousTotals.commissionAmount,
      ),
    },
  };
}
