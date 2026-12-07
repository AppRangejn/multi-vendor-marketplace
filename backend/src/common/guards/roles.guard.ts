import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { METADATA_KEY, type Role } from '#common/constants/index.js';
import {
  ForbiddenActionException,
  UnauthorizedException,
} from '#common/exceptions/app.exception.js';
import type { AuthenticatedRequest } from '#common/types/auth-user.interface.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      METADATA_KEY.ROLES,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new UnauthorizedException();
    if (!required.some((role) => user.roles.includes(role))) {
      throw new ForbiddenActionException('Insufficient role');
    }
    return true;
  }
}
