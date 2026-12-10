import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import { AUTH, DI_TOKEN } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { RealtimePublisher } from '#infrastructure/realtime/realtime.publisher.js';

const keyOf = (userId: string) =>
  `${AUTH.ACCESS_REVOCATION_KEY_PREFIX}:${userId}`;

@Injectable()
export class AccessRevocationService {
  private readonly logger = new Logger(AccessRevocationService.name);

  constructor(
    @Inject(DI_TOKEN.REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService<Env, true>,
    private readonly realtime: RealtimePublisher,
  ) {}

  async revokeIssuedBefore(userId: string, revokedBefore: Date): Promise<void> {
    try {
      await this.redis.set(
        keyOf(userId),
        String(revokedBefore.getTime()),
        'EX',
        this.config.get('JWT_ACCESS_TTL', { infer: true }),
      );
    } catch (error) {
      this.logger.error(
        { err: error, userId },
        'Access token revocation was not stored',
      );
    }
    this.realtime.revokeSessions(userId, revokedBefore);
  }

  async isRevoked(userId: string, issuedAt: Date): Promise<boolean> {
    let revokedBefore: string | null;
    try {
      revokedBefore = await this.redis.get(keyOf(userId));
    } catch (error) {
      this.logger.warn(
        { err: error, userId },
        'Access token revocation check skipped',
      );
      return false;
    }
    return revokedBefore !== null && issuedAt.getTime() < Number(revokedBefore);
  }
}
