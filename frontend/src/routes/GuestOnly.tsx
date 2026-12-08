import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { PageLoader } from '@/components/feedback/PageLoader';
import { useAuth } from '@/hooks/useAuth';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { safeReturnTo } from '@/utils/return-to';

export function GuestOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  if (status === AUTH_STATUS.UNKNOWN) return <PageLoader />;
  if (status === AUTH_STATUS.AUTHENTICATED) {
    return <Navigate to={safeReturnTo(from)} replace />;
  }
  return children;
}
