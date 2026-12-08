import type { Role } from '@/constants/roles';
import type { RootState } from '@/store';
import { AUTH_STATUS, type AuthStatus } from '@/store/slices/auth.slice';
import { authResponse } from './fixtures';

export const authState = (
  status: AuthStatus,
  roles: Role[] = ['CUSTOMER'],
): Partial<RootState> => {
  const session = authResponse();
  return {
    auth:
      status === AUTH_STATUS.AUTHENTICATED
        ? {
            accessToken: session.accessToken,
            user: { ...session.user, roles },
            status,
          }
        : { accessToken: null, user: null, status },
  };
};
