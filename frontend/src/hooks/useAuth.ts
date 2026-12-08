import type { Role } from '@/constants/roles';
import {
  AUTH_STATUS,
  selectAuthStatus,
  selectCurrentUser,
} from '@/store/slices/auth.slice';
import { useAppSelector } from './store';

export function useAuth() {
  const user = useAppSelector(selectCurrentUser);
  const status = useAppSelector(selectAuthStatus);
  return {
    user,
    status,
    isAuthenticated: status === AUTH_STATUS.AUTHENTICATED,
    hasRole: (role: Role) => !!user?.roles.includes(role),
  };
}
