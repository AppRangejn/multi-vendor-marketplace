import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { useState } from 'react';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { ROLE_LABEL } from '@/constants/roles';
import { useAuth } from '@/hooks/useAuth';
import { useUpdateProfileMutation } from '@/store/api/account.api';
import { useResendEmailVerificationMutation } from '@/store/api/auth.api';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import { formatDate } from '@/utils/date';
import { profileSchema } from '@/validations/account';
import { PasswordForm } from './PasswordForm';

export function ProfilePage() {
  const { user } = useAuth();
  const [updateProfile] = useUpdateProfileMutation();
  const [saved, setSaved] = useState(false);
  const [
    resendVerification,
    { isLoading: resending, isSuccess: resent, error: resendError },
  ] = useResendEmailVerificationMutation();
  if (!user) return null;

  const submit = async (
    values: { name: string },
    helpers: FormikHelpers<{ name: string }>,
  ) => {
    helpers.setStatus(undefined);
    setSaved(false);
    try {
      const updated = await updateProfile(profileSchema.cast(values)).unwrap();
      helpers.resetForm({ values: { name: updated.name } });
      setSaved(true);
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Профіль
      </Typography>
      <Paper variant="outlined" sx={{ p: 3, maxWidth: 520 }}>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="caption" color="text.secondary">
              Email
            </Typography>
            <Typography>{user.email}</Typography>
          </Stack>
          {!user.emailVerified && (
            <Alert
              severity="warning"
              action={
                <Button
                  color="inherit"
                  size="small"
                  loading={resending}
                  onClick={() => void resendVerification()}
                >
                  Надіслати ще раз
                </Button>
              }
            >
              Email не підтверджено. Перейдіть за посиланням з листа.
            </Alert>
          )}
          {!user.emailVerified && resent && (
            <Alert severity="success">Лист надіслано на {user.email}</Alert>
          )}
          {!user.emailVerified && resendError && (
            <Alert severity="error">{errorMessage(resendError)}</Alert>
          )}
          <Stack direction="row" spacing={1}>
            {user.roles.map((role) => (
              <Chip key={role} size="small" label={ROLE_LABEL[role]} />
            ))}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            З нами з {formatDate(user.createdAt)}
          </Typography>
          <Formik
            initialValues={{ name: user.name }}
            validationSchema={profileSchema}
            onSubmit={submit}
          >
            {({ isSubmitting, dirty }) => (
              <Stack component={Form} noValidate spacing={2}>
                <FormStatusAlert />
                {saved && <Alert severity="success">Збережено</Alert>}
                <FormTextField name="name" label="Ім’я" autoComplete="name" />
                <Button
                  type="submit"
                  variant="contained"
                  disabled={!dirty}
                  loading={isSubmitting}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Зберегти
                </Button>
              </Stack>
            )}
          </Formik>
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={{ p: 3, maxWidth: 520 }}>
        <PasswordForm hasPassword={user.hasPassword} />
      </Paper>
    </Stack>
  );
}
