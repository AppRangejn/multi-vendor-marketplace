import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormHelperText from '@mui/material/FormHelperText';
import Rating from '@mui/material/Rating';
import Stack from '@mui/material/Stack';
import { Form, Formik, type FormikHelpers } from 'formik';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { ERROR_CODE } from '@/constants/messages';
import { REVIEW_RULES } from '@/constants/validation';
import { useCreateReviewMutation } from '@/store/api/account.api';
import { errorMessage, fieldErrors, toApiError } from '@/utils/api-error';
import { reviewSchema } from '@/validations/account';

interface ReviewValues {
  rating: number;
  text: string;
}

interface ReviewDialogProps {
  productId: string;
  title: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}

export function ReviewDialog({
  productId,
  title,
  open,
  onClose,
  onDone,
}: ReviewDialogProps) {
  const [createReview] = useCreateReviewMutation();

  const submit = async (
    values: ReviewValues,
    helpers: FormikHelpers<ReviewValues>,
  ) => {
    helpers.setStatus(undefined);
    const { rating, text } = reviewSchema.cast(values);
    try {
      await createReview({
        productId,
        rating,
        text: text || undefined,
      }).unwrap();
      onDone();
    } catch (error) {
      if (toApiError(error)?.code === ERROR_CODE.REVIEW_EXISTS) {
        onDone();
        return;
      }
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <Formik<ReviewValues>
        initialValues={{ rating: 0, text: '' }}
        validationSchema={reviewSchema}
        onSubmit={submit}
      >
        {({
          values,
          errors,
          touched,
          isSubmitting,
          setFieldValue,
          setFieldTouched,
        }) => (
          <Form noValidate>
            <DialogTitle>Відгук: {title}</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ pt: 1 }}>
                <FormStatusAlert />
                <Stack spacing={0.5}>
                  <Rating
                    name="rating"
                    size="large"
                    value={values.rating || null}
                    onChange={(_event, value) => {
                      void setFieldValue(
                        'rating',
                        value !== null && Number.isFinite(value) ? value : 0,
                      );
                      void setFieldTouched('rating', true, false);
                    }}
                  />
                  {touched.rating && errors.rating && (
                    <FormHelperText error>{errors.rating}</FormHelperText>
                  )}
                </Stack>
                <FormTextField
                  name="text"
                  label="Коментар (необов’язково)"
                  multiline
                  minRows={3}
                  slotProps={{
                    htmlInput: { maxLength: REVIEW_RULES.TEXT_MAX_LENGTH },
                  }}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>Скасувати</Button>
              <Button type="submit" variant="contained" loading={isSubmitting}>
                Надіслати
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
}
