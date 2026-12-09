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
import { DISPUTE_RULES } from '@/constants/validation';
import { useOpenDisputeMutation } from '@/store/api/account.api';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import { disputeSchema } from '@/validations/account';

interface DisputeDialogProps {
  sellerOrderId: string;
  storeName: string;
  open: boolean;
  onClose: () => void;
}

export function DisputeDialog({
  sellerOrderId,
  storeName,
  open,
  onClose,
}: DisputeDialogProps) {
  const [openDispute] = useOpenDisputeMutation();

  const submit = async (
    values: { reason: string },
    helpers: FormikHelpers<{ reason: string }>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await openDispute({
        sellerOrderId,
        reason: disputeSchema.cast(values).reason,
      }).unwrap();
      onClose();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <Formik
        initialValues={{ reason: '' }}
        validationSchema={disputeSchema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Form noValidate>
            <DialogTitle>Відкрити спір</DialogTitle>
            <DialogContent>
              <Stack spacing={2}>
                <DialogContentText>
                  Опишіть проблему із замовленням від «{storeName}».
                  Адміністратор розгляне спір і вирішить щодо повернення коштів.
                </DialogContentText>
                <FormStatusAlert />
                <FormTextField
                  name="reason"
                  label="Причина"
                  multiline
                  minRows={4}
                  autoFocus
                  slotProps={{
                    htmlInput: { maxLength: DISPUTE_RULES.REASON_MAX_LENGTH },
                  }}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>Скасувати</Button>
              <Button
                type="submit"
                variant="contained"
                color="warning"
                loading={isSubmitting}
              >
                Відкрити спір
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
}
