import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { Link as RouterLink } from 'react-router';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { PasswordField } from '@/components/forms/PasswordField';
import { ROUTES } from '@/constants/routes';
import { useLoginMutation } from '@/store/api/auth.api';
import type { LoginValues } from '@/types/auth-forms';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import { loginSchema } from '@/validations/auth';
import { AuthDivider } from './AuthDivider';
import { useAuthRedirect } from './useAuthRedirect';

const initialValues: LoginValues = { email: '', password: '' };

export function LoginPage() {
  const [login] = useLoginMutation();
  const { returnTo, redirect } = useAuthRedirect();

  const submit = async (
    values: LoginValues,
    helpers: FormikHelpers<LoginValues>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await login(loginSchema.cast(values)).unwrap();
      await redirect();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Stack spacing={3}>
      <Typography variant="h5" component="h1">
        Вхід
      </Typography>
      <Formik
        initialValues={initialValues}
        validationSchema={loginSchema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Stack component={Form} noValidate spacing={2}>
            <FormStatusAlert />
            <FormTextField
              name="email"
              label="Email"
              type="email"
              autoComplete="email"
              autoFocus
            />
            <PasswordField
              name="password"
              label="Пароль"
              autoComplete="current-password"
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              loading={isSubmitting}
            >
              Увійти
            </Button>
          </Stack>
        )}
      </Formik>
      <AuthDivider />
      <GoogleSignInButton returnTo={returnTo} />
      <Typography variant="body2" sx={{ textAlign: 'center' }}>
        Немає акаунта?{' '}
        <Link
          component={RouterLink}
          to={ROUTES.REGISTER}
          state={{ from: returnTo }}
        >
          Зареєструватися
        </Link>
      </Typography>
    </Stack>
  );
}
