import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { useState } from 'react';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { PasswordField } from '@/components/forms/PasswordField';
import { ERROR_CODE, ERROR_MESSAGES } from '@/constants/messages';
import { PASSWORD_POLICY } from '@/constants/validation';
import { useChangePasswordMutation } from '@/store/api/account.api';
import { errorMessage, fieldErrors, toApiError } from '@/utils/api-error';
import { passwordSchema } from '@/validations/account';

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const EMPTY: PasswordValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [changePassword] = useChangePasswordMutation();
  const [done, setDone] = useState<string | null>(null);
  const schema = passwordSchema(hasPassword);

  const submit = async (
    values: PasswordValues,
    helpers: FormikHelpers<PasswordValues>,
  ) => {
    helpers.setStatus(undefined);
    setDone(null);
    try {
      await changePassword({
        currentPassword: hasPassword ? values.currentPassword : undefined,
        newPassword: values.newPassword,
      }).unwrap();
      helpers.resetForm({ values: EMPTY });
      setDone(
        hasPassword
          ? 'Пароль змінено. На інших пристроях потрібно увійти знову.'
          : 'Пароль встановлено. Тепер можна входити і через email.',
      );
    } catch (error) {
      if (toApiError(error)?.code === ERROR_CODE.CURRENT_PASSWORD_INVALID) {
        helpers.setFieldError(
          'currentPassword',
          ERROR_MESSAGES[ERROR_CODE.CURRENT_PASSWORD_INVALID],
        );
        return;
      }
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h6" component="h2">
        {hasPassword ? 'Змінити пароль' : 'Встановити пароль'}
      </Typography>
      {!hasPassword && (
        <Typography variant="body2" color="text.secondary">
          Зараз ви входите лише через Google. Задайте пароль, щоб входити і за
          email.
        </Typography>
      )}
      <Formik initialValues={EMPTY} validationSchema={schema} onSubmit={submit}>
        {({ isSubmitting }) => (
          <Stack component={Form} noValidate spacing={2}>
            <FormStatusAlert />
            {done && <Alert severity="success">{done}</Alert>}
            {hasPassword && (
              <PasswordField
                name="currentPassword"
                label="Поточний пароль"
                autoComplete="current-password"
              />
            )}
            <PasswordField
              name="newPassword"
              label="Новий пароль"
              autoComplete="new-password"
              helperText={`Від ${PASSWORD_POLICY.MIN_LENGTH} до ${PASSWORD_POLICY.MAX_LENGTH} символів`}
            />
            <PasswordField
              name="confirmPassword"
              label="Повторіть новий пароль"
              autoComplete="new-password"
            />
            <Button
              type="submit"
              variant="contained"
              loading={isSubmitting}
              sx={{ alignSelf: 'flex-start' }}
            >
              {hasPassword ? 'Змінити пароль' : 'Встановити пароль'}
            </Button>
          </Stack>
        )}
      </Formik>
    </Stack>
  );
}
