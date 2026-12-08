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
import { PASSWORD_POLICY } from '@/constants/validation';
import { ROUTES } from '@/constants/routes';
import { useRegisterMutation } from '@/store/api/auth.api';
import type { RegisterValues } from '@/types/auth-forms';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import { registerSchema } from '@/validations/auth';
import { AuthDivider } from './AuthDivider';
import { useAuthRedirect } from './useAuthRedirect';

const initialValues: RegisterValues = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
};

export function RegisterPage() {
  const [register] = useRegisterMutation();
  const { returnTo, redirect } = useAuthRedirect();

  const submit = async (
    values: RegisterValues,
    helpers: FormikHelpers<RegisterValues>,
  ) => {
    helpers.setStatus(undefined);
    const { name, email, password } = registerSchema.cast(values);
    try {
      await register({ name, email, password }).unwrap();
      await redirect();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Stack spacing={3}>
      <Typography variant="h5" component="h1">
        Реєстрація
      </Typography>
      <Formik
        initialValues={initialValues}
        validationSchema={registerSchema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Stack component={Form} noValidate spacing={2}>
            <FormStatusAlert />
            <FormTextField
              name="name"
              label="Ім’я"
              autoComplete="name"
              autoFocus
            />
            <FormTextField
              name="email"
              label="Email"
              type="email"
              autoComplete="email"
            />
            <PasswordField
              name="password"
              label="Пароль"
              autoComplete="new-password"
              helperText={`Від ${PASSWORD_POLICY.MIN_LENGTH} до ${PASSWORD_POLICY.MAX_LENGTH} символів`}
            />
            <PasswordField
              name="confirmPassword"
              label="Повторіть пароль"
              autoComplete="new-password"
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              loading={isSubmitting}
            >
              Створити акаунт
            </Button>
          </Stack>
        )}
      </Formik>
      <AuthDivider />
      <GoogleSignInButton returnTo={returnTo} />
      <Typography variant="body2" sx={{ textAlign: 'center' }}>
        Вже маєте акаунт?{' '}
        <Link
          component={RouterLink}
          to={ROUTES.LOGIN}
          state={{ from: returnTo }}
        >
          Увійти
        </Link>
      </Typography>
    </Stack>
  );
}
