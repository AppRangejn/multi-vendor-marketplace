import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODE,
  IDEMPOTENCY,
  type IdempotencyScope,
} from '#common/constants/index.js';
import { BusinessRuleException } from '#common/exceptions/app.exception.js';
import type { IdempotencyKey, Prisma } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';

export interface IdempotentRequest {
  userId: string;
  scope: IdempotencyScope;
  key: string;
  payload: unknown;
}

export interface IdempotentOutcome<T> {
  value: T;
  replayed: boolean;
}

export interface IdempotentOptions {
  status?: HttpStatus;
  timeoutMs?: number;
}

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  }
  return value;
};

export const hashPayload = (payload: unknown): string =>
  createHash('sha256')
    .update(JSON.stringify(canonical(payload ?? {})))
    .digest('hex');

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  async run<T extends object>(
    request: IdempotentRequest,
    work: (tx: PrismaTransactionClient) => Promise<T>,
    options: IdempotentOptions = {},
  ): Promise<IdempotentOutcome<T>> {
    const requestHash = hashPayload(request.payload);
    const id = {
      userId: request.userId,
      scope: request.scope,
      key: request.key,
    };

    const stored = await this.prisma.idempotencyKey.findUnique({
      where: { userId_scope_key: id },
    });
    if (stored && stored.expiresAt > new Date()) {
      return this.replay<T>(stored, requestHash);
    }

    return this.prisma.$transaction(
      async (tx) => {
        const now = new Date();
        await tx.idempotencyKey.deleteMany({
          where: { ...id, expiresAt: { lte: now } },
        });
        const { count } = await tx.idempotencyKey.createMany({
          data: [
            {
              ...id,
              requestHash,
              responseStatus: IDEMPOTENCY.PENDING_RESPONSE_STATUS,
              responseBody: {},
              expiresAt: new Date(now.getTime() + IDEMPOTENCY.TTL_MS),
            },
          ],
          skipDuplicates: true,
        });
        if (count === 0) {
          const winner = await tx.idempotencyKey.findUniqueOrThrow({
            where: { userId_scope_key: id },
          });
          return this.replay<T>(winner, requestHash);
        }

        const result = await work(tx);
        await tx.idempotencyKey.update({
          where: { userId_scope_key: id },
          data: {
            responseStatus: options.status ?? HttpStatus.CREATED,
            responseBody: JSON.parse(
              JSON.stringify(result),
            ) as Prisma.InputJsonObject,
          },
        });
        return { value: result, replayed: false };
      },
      options.timeoutMs ? { timeout: options.timeoutMs } : undefined,
    );
  }

  private replay<T>(
    stored: IdempotencyKey,
    requestHash: string,
  ): IdempotentOutcome<T> {
    if (stored.requestHash !== requestHash) {
      throw new BusinessRuleException(
        ERROR_CODE.IDEMPOTENCY_KEY_REUSED,
        'This Idempotency-Key was already used with a different request',
      );
    }
    return { value: stored.responseBody as T, replayed: true };
  }
}
