import { describe, expect, it } from 'vitest';
import { daysBetween, isoDay, lastDays } from './period';

describe('period', () => {
  const now = Date.parse('2026-12-09T22:30:00Z');

  it('builds an inclusive window of the last N UTC days', () => {
    expect(lastDays(30, now)).toEqual({ from: '2026-11-10', to: '2026-12-09' });
    expect(daysBetween('2026-11-10', '2026-12-09')).toBe(30);
  });

  it('formats a UTC day', () => {
    expect(isoDay(now)).toBe('2026-12-09');
  });
});
