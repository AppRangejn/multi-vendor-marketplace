import { ANALYTICS_RULES, ERROR_CODE } from '#common/constants/index.js';
import {
  daysBetween,
  percentChange,
  ratio,
  resolvePeriod,
  trailingWindows,
} from './analytics-math.js';

const now = new Date('2026-12-08T15:30:00Z');

describe('analytics math', () => {
  it('defaults to the trailing 30 UTC days', () => {
    const period = resolvePeriod({}, now);
    expect(period).toEqual({ from: '2026-11-09', to: '2026-12-08' });
    expect(daysBetween(period)).toBe(ANALYTICS_RULES.DEFAULT_PERIOD_DAYS);
  });

  it.each([
    [{ from: '2026-12-09', to: '2026-12-08' }],
    [{ from: '2026-02-30', to: '2026-03-01' }],
    [{ from: '2024-01-01', to: '2026-01-01' }],
  ])('rejects invalid period %o', (query) => {
    expect(() => resolvePeriod(query, now)).toThrow(
      expect.objectContaining({ code: ERROR_CODE.INVALID_PERIOD }),
    );
  });

  it('builds adjacent current and previous windows', () => {
    expect(trailingWindows(30, now)).toEqual({
      current: { from: '2026-11-09', to: '2026-12-08' },
      previous: { from: '2026-10-10', to: '2026-11-08' },
    });
    expect(trailingWindows(1, now).previous).toEqual({
      from: '2026-12-07',
      to: '2026-12-07',
    });
  });

  it('computes rates and changes without dividing by zero', () => {
    expect(ratio(1, 3)).toBe(0.3333);
    expect(ratio(5, 0)).toBe(0);
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(10, 0)).toBeNull();
  });
});
