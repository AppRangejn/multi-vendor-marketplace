import { describe, expect, it } from 'vitest';
import { auction } from '@/test/fixtures';
import {
  countdown,
  formatCountdown,
  mergeAuction,
  replaceAuction,
} from './auction';

describe('auction utils', () => {
  it('applies only newer live versions and keeps unknown fields', () => {
    const current = auction();
    expect(mergeAuction(current, 5, { currentPrice: 1 })).toBeNull();
    const next = mergeAuction(current, 6, {
      currentPrice: 125000,
      bidsCount: 4,
    });
    expect(next).toMatchObject({
      currentPrice: 125000,
      bidsCount: 4,
      version: 6,
      title: current.title,
    });
  });

  it('replaces with a snapshot but keeps the server time of the REST response', () => {
    const current = auction({ serverTime: '2026-12-09T10:00:00.000Z' });
    expect(replaceAuction(current, auction({ version: 4 }))).toBeNull();
    const next = replaceAuction(
      current,
      auction({ version: 7, serverTime: 'later' }),
    );
    expect(next).toMatchObject({
      version: 7,
      serverTime: '2026-12-09T10:00:00.000Z',
    });
  });

  it('formats the remaining time', () => {
    const now = Date.parse('2026-12-09T10:00:00.000Z');
    expect(formatCountdown(countdown('2026-12-09T11:02:03.000Z', now))).toBe(
      '01:02:03',
    );
    expect(formatCountdown(countdown('2026-12-11T10:00:05.000Z', now))).toBe(
      '2 д 00:00:05',
    );
    expect(countdown('2026-12-09T09:00:00.000Z', now).done).toBe(true);
  });
});
