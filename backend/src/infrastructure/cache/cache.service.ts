import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { CACHE_KEY, DI_TOKEN, METRIC_LABEL } from '#common/constants/index.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';

export const CACHE_RESULT = {
  HIT: 'hit',
  MISS: 'miss',
  ERROR: 'error',
} as const;

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(
    @Inject(DI_TOKEN.REDIS_CLIENT) private readonly redis: Redis,
    private readonly metrics: MetricsService,
  ) {}

  async getOrLoad<T>(
    name: string,
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
    shouldCache: (value: T) => boolean = () => true,
  ): Promise<T> {
    const cached = await this.read<T>(name, key);
    if (cached !== undefined) return cached;
    const value = await load();
    if (shouldCache(value)) await this.write(key, value, ttlSeconds);
    return value;
  }

  async delete(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await this.safely('delete', () => this.redis.del(...keys));
  }

  async readMany<T>(
    name: string,
    keys: readonly string[],
  ): Promise<Map<string, T>> {
    const found = new Map<string, T>();
    if (keys.length === 0) return found;
    try {
      const raws = await this.redis.mget(...keys);
      raws.forEach((raw, index) => {
        this.count(name, raw === null ? CACHE_RESULT.MISS : CACHE_RESULT.HIT);
        if (raw !== null) found.set(keys[index], JSON.parse(raw) as T);
      });
    } catch (error) {
      this.count(name, CACHE_RESULT.ERROR);
      this.logger.warn({ err: error }, 'Cache read failed, falling back');
    }
    return found;
  }

  async writeMany(
    entries: readonly (readonly [string, unknown])[],
    ttlSeconds: number,
  ): Promise<void> {
    if (entries.length === 0) return;
    await this.safely('write', () => {
      const pipeline = this.redis.pipeline();
      for (const [key, value] of entries) {
        pipeline.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      }
      return pipeline.exec();
    });
  }

  async invalidateProduct(productId: string): Promise<void> {
    await this.invalidateProducts([productId]);
  }

  async invalidateProducts(productIds: readonly string[]): Promise<void> {
    await this.delete(...productIds.map((id) => CACHE_KEY.product(id)));
  }

  async invalidateCategories(): Promise<void> {
    await this.delete(CACHE_KEY.categories);
  }

  async searchFingerprints(
    ids: readonly string[],
  ): Promise<(string | null)[] | undefined> {
    if (ids.length === 0) return [];
    return this.safely('fingerprints', () =>
      this.redis.hmget(CACHE_KEY.searchFingerprints, ...ids),
    );
  }

  async storeSearchFingerprints(
    fingerprints: Readonly<Record<string, string>>,
  ): Promise<void> {
    if (Object.keys(fingerprints).length === 0) return;
    await this.safely('fingerprints', () =>
      this.redis.hset(CACHE_KEY.searchFingerprints, fingerprints),
    );
  }

  async catalogGeneration(): Promise<number> {
    const value = await this.safely('generation', () =>
      this.redis.get(CACHE_KEY.catalogGeneration),
    );
    return Number(value ?? 0);
  }

  async bumpCatalogGeneration(): Promise<void> {
    await this.safely('bump', () =>
      this.redis.incr(CACHE_KEY.catalogGeneration),
    );
  }

  private async read<T>(name: string, key: string): Promise<T | undefined> {
    try {
      const raw = await this.redis.get(key);
      this.count(name, raw === null ? CACHE_RESULT.MISS : CACHE_RESULT.HIT);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch (error) {
      this.count(name, CACHE_RESULT.ERROR);
      this.logger.warn({ err: error, key }, 'Cache read failed, falling back');
      return undefined;
    }
  }

  private async write(key: string, value: unknown, ttlSeconds: number) {
    await this.safely('write', () =>
      this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds),
    );
  }

  private async safely<T>(
    operation: string,
    fn: () => Promise<T>,
  ): Promise<T | undefined> {
    try {
      return await fn();
    } catch (error) {
      this.logger.warn({ err: error, operation }, 'Cache operation failed');
      return undefined;
    }
  }

  private count(name: string, result: string): void {
    this.metrics.cacheRequests.inc({
      [METRIC_LABEL.CACHE]: name,
      [METRIC_LABEL.RESULT]: result,
    });
  }
}
