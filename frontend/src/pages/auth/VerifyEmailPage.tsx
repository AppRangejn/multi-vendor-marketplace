import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useEffect, useRef } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { PageLoader } from '@/components/feedback/PageLoader';
import { ERROR_CODE, ERROR_MESSAGES } from '@/constants/messages';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { useVerifyEmailMutation } from '@/store/api/auth.api';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { errorMessage } from '@/utils/api-error';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { status } = useAuth();
  const token = params.get('token');
  const [verifyEmail, { isSuccess, isError, error }] = useVerifyEmailMutation();
  const requested = useRef<string | null>(null);

  useEffect(() => {
    if (!token || status === AUTH_STATUS.UNKNOWN) return;
    if (requested.current === token) return;
    requested.current = token;
    void verifyEmail({ token });
  }, [token, status, verifyEmail]);

  const authenticated = status === AUTH_STATUS.AUTHENTICATED;
  const next = authenticated
    ? { to: ROUTES.ACCOUNT, label: 'Перейти до профілю' }
    : { to: ROUTES.LOGIN, label: 'Увійти' };

  if (token && !isSuccess && !isError) return <PageLoader />;

  return (
    <Stack spacing={2}>
      {isSuccess ? (
        <Alert severity="success">Email підтверджено.</Alert>
      ) : (
        <Alert severity="error" role="alert">
          {token
            ? errorMessage(error)
            : ERROR_MESSAGES[ERROR_CODE.EMAIL_VERIFICATION_TOKEN_INVALID]}
        </Alert>
      )}
      <Button component={RouterLink} to={next.to} replace variant="contained">
        {next.label}
      </Button>
    </Stack>
  );
}
