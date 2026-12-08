import { useLocation, useNavigate } from 'react-router';
import { safeReturnTo } from '@/utils/return-to';

export function useAuthRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const returnTo = safeReturnTo(
    (location.state as { from?: string } | null)?.from,
  );
  return {
    returnTo,
    redirect: () => navigate(returnTo, { replace: true }),
  };
}
