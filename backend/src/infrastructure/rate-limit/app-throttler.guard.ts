import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '#common/types/auth-user.interface.js';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: AuthenticatedRequest): Promise<string> {
    return Promise.resolve(
      req.user ? `user:${req.user.id}` : `ip:${req.ip ?? 'unknown'}`,
    );
  }
}
