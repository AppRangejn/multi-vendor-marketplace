import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import { Form, Formik, type FormikHelpers } from 'formik';
import { useMemo } from 'react';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { errorMessage } from '@/utils/api-error';
import { reasonSchema } from '@/validations/admin';

interface ReasonValues {
  reason: string;
}

interface ReasonDialogProps {
  title: string;
  text: string;
  label: string;
  confirmLabel: string;
  maxLength: number;
  onSubmit: (reason: string) => Promise<unknown>;
  onClose: () => void;
}

export function ReasonDialog({
  title,
  text,
  label,
  confirmLabel,
  maxLength,
  onSubmit,
  onClose,
}: ReasonDialogProps) {
  const schema = useMemo(() => reasonSchema(maxLength), [maxLength]);

  const submit = async (
    values: ReasonValues,
    helpers: FormikHelpers<ReasonValues>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await onSubmit(values.reason.trim());
      onClose();
    } catch (error) {
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Formik<ReasonValues>
        initialValues={{ reason: '' }}
        validationSchema={schema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Form noValidate>
            <DialogTitle>{title}</DialogTitle>
            <DialogContent>
              <Stack spacing={2}>
                <DialogContentText>{text}</DialogContentText>
                <FormStatusAlert />
                <FormTextField
                  name="reason"
                  label={label}
                  multiline
                  minRows={3}
                  slotProps={{ htmlInput: { maxLength } }}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>Скасувати</Button>
              <Button
                type="submit"
                color="error"
                variant="contained"
                loading={isSubmitting}
              >
                {confirmLabel}
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
}
