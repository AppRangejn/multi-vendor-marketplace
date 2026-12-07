import type { Request } from 'express';
import type { Role } from '#common/constants/index.js';

export interface AuthUser {
  id: string;
  email: string;
  roles: Role[];
}

export type AuthenticatedRequest = Request & { user?: AuthUser };

export interface ClientMeta {
  userAgent?: string;
  ip?: string;
}
