import { useEffect } from 'react';
import { Outlet } from 'react-router';
import { useAppSelector } from '@/hooks/store';
import { useRestoreSessionMutation } from '@/store/api/auth.api';
import { AUTH_STATUS, selectAuthStatus } from '@/store/slices/auth.slice';

export function RootLayout() {
  const status = useAppSelector(selectAuthStatus);
  const [restoreSession] = useRestoreSessionMutation();

  useEffect(() => {
    if (status === AUTH_STATUS.UNKNOWN) void restoreSession();
  }, [status, restoreSession]);

  return <Outlet />;
}
