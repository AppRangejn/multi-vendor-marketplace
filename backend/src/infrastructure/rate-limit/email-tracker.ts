import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { METADATA_KEY } from '#common/constants/index.js';

const reflector = new Reflector();

export const skipUnlessPerEmail = (context: ExecutionContext): boolean =>
  context.getType() !== 'http' ||
  !reflector.getAllAndOverride<boolean>(METADATA_KEY.THROTTLE_PER_EMAIL, [
    context.getHandler(),
    context.getClass(),
  ]);

interface TrackedRequest {
  ip?: string;
  body?: { email?: unknown };
}

export const emailTracker = (req: Record<string, unknown>): Promise<string> => {
  const { ip, body } = req as TrackedRequest;
  const email = body?.email;
  return Promise.resolve(
    typeof email === 'string' && email.trim().length > 0
      ? `email:${email.trim().toLowerCase()}`
      : `ip:${ip ?? 'unknown'}`,
  );
};
