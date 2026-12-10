import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { UnauthorizedException } from '#common/exceptions/app.exception.js';
import type {
  AuthenticatedRequest,
  AuthUser,
} from '#common/types/auth-user.interface.js';

export const currentUserFactory = (
  _data: unknown,
  context: ExecutionContext,
): AuthUser => {
  const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!user) throw new UnauthorizedException();
  return user;
};

export const CurrentUser = createParamDecorator(currentUserFactory);

export const viewerFactory = (
  _data: unknown,
  context: ExecutionContext,
): AuthUser | undefined =>
  context.switchToHttp().getRequest<AuthenticatedRequest>().user;

export const Viewer = createParamDecorator(viewerFactory);
