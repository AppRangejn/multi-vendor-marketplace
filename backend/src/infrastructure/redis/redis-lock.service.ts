import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { DI_TOKEN } from '#common/constants/index.js';

const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export class LockUnavailableError extends Error {
  constructor(readonly keys: string[]) {
    super(`Lock busy: ${keys.join(', ')}`);
    this.name = LockUnavailableError.name;
  }
}

@Injectable()
export class RedisLockService {
  constructor(@Inject(DI_TOKEN.REDIS_CLIENT) private readonly redis: Redis) {}

  async withLocks<T>(
    keys: readonly string[],
    ttlMs: number,
    work: () => Promise<T>,
  ): Promise<T> {
    const token = randomUUID();
    const unique = [...new Set(keys)].sort();
    const acquired: string[] = [];
    try {
      for (const key of unique) {
        const ok = await this.redis.set(key, token, 'PX', ttlMs, 'NX');
        if (ok !== 'OK') throw new LockUnavailableError([key]);
        acquired.push(key);
      }
      return await work();
    } finally {
      await Promise.all(
        acquired.map((key) => this.redis.eval(RELEASE_SCRIPT, 1, key, token)),
      );
    }
  }
}
