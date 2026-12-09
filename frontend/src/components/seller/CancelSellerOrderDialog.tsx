import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import { Form, Formik, type FormikHelpers } from 'formik';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { useCancelSellerOrderMutation } from '@/store/api/seller.api';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import { cancelSellerOrderSchema } from '@/validations/seller';

interface CancelValues {
  reason: string;
}

interface CancelSellerOrderDialogProps {
  sellerOrderId: string;
  onClose: () => void;
}

export function CancelSellerOrderDialog({
  sellerOrderId,
  onClose,
}: CancelSellerOrderDialogProps) {
  const [cancel] = useCancelSellerOrderMutation();

  const submit = async (
    values: CancelValues,
    helpers: FormikHelpers<CancelValues>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await cancel({
        id: sellerOrderId,
        reason: values.reason.trim(),
      }).unwrap();
      onClose();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Formik<CancelValues>
        initialValues={{ reason: '' }}
        validationSchema={cancelSellerOrderSchema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Form noValidate>
            <DialogTitle>Скасувати замовлення</DialogTitle>
            <DialogContent>
              <Stack spacing={2}>
                <DialogContentText>
                  Покупцю буде повернено кошти за всі позиції, а товар
                  повернеться на склад.
                </DialogContentText>
                <FormStatusAlert />
                <FormTextField
                  name="reason"
                  label="Причина"
                  multiline
                  minRows={3}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>Назад</Button>
              <Button
                type="submit"
                color="error"
                variant="contained"
                loading={isSubmitting}
              >
                Скасувати замовлення
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
}
