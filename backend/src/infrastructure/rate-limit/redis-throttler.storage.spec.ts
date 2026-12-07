import type { Redis } from 'ioredis';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';

describe('RedisThrottlerStorage', () => {
  it('namespaces keys and converts milliseconds to seconds', async () => {
    const evalScript = vi.fn().mockResolvedValue([6, 59_001, 1, 60_000]);
    const storage = new RedisThrottlerStorage({
      eval: evalScript,
    } as unknown as Redis);

    const record = await storage.increment('k', 60_000, 5, 60_000, 'default');

    expect(evalScript).toHaveBeenCalledWith(
      expect.any(String),
      2,
      'throttle:default:k:hits',
      'throttle:default:k:block',
      60_000,
      5,
      60_000,
    );
    expect(record).toEqual({
      totalHits: 6,
      timeToExpire: 60,
      isBlocked: true,
      timeToBlockExpire: 60,
    });
  });
});
