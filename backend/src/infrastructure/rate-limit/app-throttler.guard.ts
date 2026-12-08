import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '#common/types/auth-user.interface.js';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  override canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return Promise.resolve(true);
    return super.canActivate(context);
  }

  protected override getTracker(req: AuthenticatedRequest): Promise<string> {
    return Promise.resolve(
      req.user ? `user:${req.user.id}` : `ip:${req.ip ?? 'unknown'}`,
    );
  }
}
