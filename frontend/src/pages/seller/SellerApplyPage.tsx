import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { Link as RouterLink } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { ROLE } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { SELLER_APPLICATION_STATUS } from '@/constants/seller';
import { SELLER_LIMITS } from '@/constants/validation';
import { useAuth } from '@/hooks/useAuth';
import { useRestoreSessionMutation } from '@/store/api/auth.api';
import {
  useApplySellerMutation,
  useGetSellerApplicationQuery,
} from '@/store/api/seller.api';
import { errorMessage, fieldErrors, toApiError } from '@/utils/api-error';
import { formatDateTime } from '@/utils/date';
import { sellerApplicationSchema } from '@/validations/seller';

interface ApplicationValues {
  storeName: string;
  description: string;
}

function ApplicationForm({ initial }: { initial?: ApplicationValues }) {
  const [apply] = useApplySellerMutation();

  const submit = async (
    values: ApplicationValues,
    helpers: FormikHelpers<ApplicationValues>,
  ) => {
    helpers.setStatus(undefined);
    const { storeName, description } = sellerApplicationSchema.cast(values);
    try {
      await apply({
        storeName,
        description: description || undefined,
      }).unwrap();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Formik<ApplicationValues>
      initialValues={initial ?? { storeName: '', description: '' }}
      validationSchema={sellerApplicationSchema}
      onSubmit={submit}
    >
      {({ isSubmitting }) => (
        <Stack component={Form} noValidate spacing={2}>
          <FormStatusAlert />
          <FormTextField
            name="storeName"
            label="Назва магазину"
            slotProps={{
              htmlInput: { maxLength: SELLER_LIMITS.STORE_NAME_MAX_LENGTH },
            }}
          />
          <FormTextField
            name="description"
            label="Опис магазину (необов’язково)"
            multiline
            minRows={3}
            slotProps={{
              htmlInput: {
                maxLength: SELLER_LIMITS.STORE_DESCRIPTION_MAX_LENGTH,
              },
            }}
          />
          <Button
            type="submit"
            variant="contained"
            loading={isSubmitting}
            sx={{ alignSelf: 'flex-start' }}
          >
            Подати заявку
          </Button>
        </Stack>
      )}
    </Formik>
  );
}

export function SellerApplyPage() {
  const { hasRole } = useAuth();
  const { data, error, isLoading, refetch } = useGetSellerApplicationQuery();
  const [restoreSession, { isLoading: refreshing }] =
    useRestoreSessionMutation();
  const missing = toApiError(error)?.statusCode === 404;

  if (hasRole(ROLE.SELLER)) {
    return (
      <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Alert severity="success">Ваш магазин схвалено.</Alert>
        <Button component={RouterLink} to={ROUTES.SELLER} variant="contained">
          До кабінету продавця
        </Button>
      </Stack>
    );
  }

  let content;
  if (isLoading) content = <Skeleton variant="rounded" height={200} />;
  else if (error && !missing)
    content = <QueryError error={error} onRetry={() => void refetch()} />;
  else if (!data || missing) content = <ApplicationForm />;
  else if (data.status === SELLER_APPLICATION_STATUS.PENDING) {
    content = (
      <Alert severity="info">
        Заявку на магазин «{data.storeName}» подано{' '}
        {formatDateTime(data.createdAt)}. Ми повідомимо, щойно адміністратор її
        розгляне.
      </Alert>
    );
  } else if (data.status === SELLER_APPLICATION_STATUS.REJECTED) {
    content = (
      <Stack spacing={2}>
        <Alert severity="warning">
          Заявку відхилено{data.rejectReason ? `: ${data.rejectReason}` : '.'}{' '}
          Ви можете подати її повторно.
        </Alert>
        <ApplicationForm
          initial={{
            storeName: data.storeName,
            description: data.description ?? '',
          }}
        />
      </Stack>
    );
  } else {
    content = (
      <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Alert severity="success">
          Заявку схвалено! Оновіть доступ, щоб відкрити кабінет продавця.
        </Alert>
        <Button
          variant="contained"
          loading={refreshing}
          onClick={() => void restoreSession()}
        >
          Оновити доступ
        </Button>
      </Stack>
    );
  }

  return (
    <Stack spacing={2} sx={{ maxWidth: 640 }}>
      <Typography variant="h4" component="h1">
        Стати продавцем
      </Typography>
      <Typography color="text.secondary">
        Після схвалення заявки ви зможете додавати товари, проводити аукціони та
        отримувати виплати.
      </Typography>
      <Paper variant="outlined" sx={{ p: 3 }}>
        {content}
      </Paper>
    </Stack>
  );
}
