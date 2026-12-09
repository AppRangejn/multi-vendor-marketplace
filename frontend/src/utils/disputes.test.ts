import { describe, expect, it } from 'vitest';
import { dispute, sellerOrder } from '@/test/fixtures';
import { canOpenDispute } from './disputes';

const DAY = 86_400_000;

describe('canOpenDispute', () => {
  const now = Date.now();

  it('allows shipped or completed orders inside the 14 day window', () => {
    expect(canOpenDispute(sellerOrder(), [], now)).toBe(true);
    expect(
      canOpenDispute(
        sellerOrder({ status: 'SHIPPED', completedAt: null }),
        [],
        now,
      ),
    ).toBe(true);
  });

  it('counts the window from completion, falling back to shipping', () => {
    const old = new Date(now - 15 * DAY).toISOString();
    expect(canOpenDispute(sellerOrder({ completedAt: old }), [], now)).toBe(
      false,
    );
    expect(
      canOpenDispute(
        sellerOrder({ status: 'SHIPPED', completedAt: null, shippedAt: old }),
        [],
        now,
      ),
    ).toBe(false);
  });

  it('rejects other statuses and orders with an active dispute', () => {
    expect(canOpenDispute(sellerOrder({ status: 'PROCESSING' }), [], now)).toBe(
      false,
    );
    expect(canOpenDispute(sellerOrder(), [dispute()], now)).toBe(false);
    expect(
      canOpenDispute(sellerOrder(), [dispute({ status: 'RESOLVED' })], now),
    ).toBe(true);
  });
});
