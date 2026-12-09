import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { PageLoader } from '@/components/feedback/PageLoader';
import type { Role } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { ForbiddenPage } from '@/pages/errors/ForbiddenPage';
import { AUTH_STATUS } from '@/store/slices/auth.slice';

interface RequireAuthProps {
  roles?: readonly Role[];
  fallback?: ReactNode;
  children: ReactNode;
}

export function RequireAuth({ roles, fallback, children }: RequireAuthProps) {
  const { status, hasRole } = useAuth();
  const location = useLocation();

  if (status === AUTH_STATUS.UNKNOWN) return <PageLoader />;
  if (status === AUTH_STATUS.ANONYMOUS) {
    return (
      <Navigate
        to={ROUTES.LOGIN}
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (roles && !roles.some(hasRole)) return fallback ?? <ForbiddenPage />;
  return children;
}
