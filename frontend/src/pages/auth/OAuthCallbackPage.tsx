import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import { PageLoader } from '@/components/feedback/PageLoader';
import { ERROR_CODE, ERROR_MESSAGES } from '@/constants/messages';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { clearReturnTo, readReturnTo } from '@/utils/return-to';

export function OAuthCallbackPage() {
  const [params] = useSearchParams();
  const { status } = useAuth();
  const navigate = useNavigate();
  const [returnTo] = useState(readReturnTo);
  const errorCode = params.get('error');

  useEffect(() => {
    if (errorCode) {
      clearReturnTo();
    } else if (status === AUTH_STATUS.AUTHENTICATED) {
      clearReturnTo();
      void navigate(returnTo, { replace: true });
    }
  }, [errorCode, status, returnTo, navigate]);

  if (!errorCode && status !== AUTH_STATUS.ANONYMOUS) return <PageLoader />;

  const message =
    ERROR_MESSAGES[errorCode ?? ERROR_CODE.OAUTH_FAILED] ??
    ERROR_MESSAGES[ERROR_CODE.OAUTH_FAILED];

  return (
    <Stack spacing={2}>
      <Alert severity="error" role="alert">
        {message}
      </Alert>
      <Button
        component={RouterLink}
        to={ROUTES.LOGIN}
        replace
        variant="contained"
      >
        Повернутися до входу
      </Button>
    </Stack>
  );
}
