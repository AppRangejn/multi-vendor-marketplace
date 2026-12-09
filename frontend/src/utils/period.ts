const DAY_MS = 24 * 60 * 60 * 1000;

export const isoDay = (time: number): string =>
  new Date(time).toISOString().slice(0, 10);

export function lastDays(
  days: number,
  now: number,
): { from: string; to: string } {
  return { from: isoDay(now - (days - 1) * DAY_MS), to: isoDay(now) };
}

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
