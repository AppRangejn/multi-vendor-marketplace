import type { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import type { Env } from '#config/env.schema.js';
import type { RealtimePublisher } from '#infrastructure/realtime/realtime.publisher.js';
import { AccessRevocationService } from './access-revocation.service.js';

const KEY = 'auth:access-revoked-before:user-1';

function setup() {
  const store = new Map<string, string>();
  const redis = {
    set: vi.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve('OK');
    }),
    get: vi.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
  };
  const config = { get: () => 900 } as unknown as ConfigService<Env, true>;
  const realtime = { revokeSessions: vi.fn() };
  const service = new AccessRevocationService(
    redis as unknown as Redis,
    config,
    realtime as unknown as RealtimePublisher,
  );
  return { service, redis, realtime };
}

describe('AccessRevocationService', () => {
  it('stores the cutoff for one access token lifetime and notifies sockets', async () => {
    const { service, redis, realtime } = setup();
    const cutoff = new Date('2026-12-10T12:00:00.000Z');
    await service.revokeIssuedBefore('user-1', cutoff);
    expect(redis.set).toHaveBeenCalledWith(
      KEY,
      String(cutoff.getTime()),
      'EX',
      900,
    );
    expect(realtime.revokeSessions).toHaveBeenCalledWith('user-1', cutoff);
  });

  it('revokes only tokens issued before the cutoff', async () => {
    const { service } = setup();
    const cutoff = new Date('2026-12-10T12:00:00.000Z');
    await service.revokeIssuedBefore('user-1', cutoff);
    expect(
      await service.isRevoked('user-1', new Date(cutoff.getTime() - 1)),
    ).toBe(true);
    expect(await service.isRevoked('user-1', cutoff)).toBe(false);
    expect(
      await service.isRevoked('user-2', new Date(cutoff.getTime() - 1)),
    ).toBe(false);
  });

  it('fails open when Redis is unavailable', async () => {
    const { service, redis, realtime } = setup();
    redis.get.mockRejectedValue(new Error('down'));
    redis.set.mockRejectedValue(new Error('down'));
    await expect(service.isRevoked('user-1', new Date(0))).resolves.toBe(false);
    await expect(
      service.revokeIssuedBefore('user-1', new Date()),
    ).resolves.toBeUndefined();
    expect(realtime.revokeSessions).toHaveBeenCalled();
  });
});
