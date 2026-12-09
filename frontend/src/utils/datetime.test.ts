import { describe, expect, it } from 'vitest';
import { addMs, fromLocalInput, toLocalInput } from './datetime';

describe('datetime', () => {
  it('round-trips between ISO and datetime-local values', () => {
    const iso = new Date(2026, 11, 9, 14, 5).toISOString();
    expect(toLocalInput(iso)).toBe('2026-12-09T14:05');
    expect(fromLocalInput('2026-12-09T14:05')).toBe(iso);
  });

  it('treats empty and invalid values as missing', () => {
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('nope')).toBe('');
    expect(fromLocalInput('')).toBeUndefined();
    expect(fromLocalInput('nope')).toBeUndefined();
  });

  it('adds milliseconds to a base time', () => {
    const base = new Date(2026, 11, 9, 23, 30).getTime();
    expect(addMs(base, 60 * 60 * 1000)).toBe('2026-12-10T00:30');
  });
});
