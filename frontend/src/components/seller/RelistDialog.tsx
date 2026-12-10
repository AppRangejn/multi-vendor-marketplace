import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import { Form, Formik, type FormikHelpers } from 'formik';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { useRelistAuctionMutation } from '@/store/api/seller.api';
import type { Auction } from '@/types/auction';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import { fromLocalInput } from '@/utils/datetime';
import { parseMajor, toMajor, toMinor } from '@/utils/money';
import { relistSchema } from '@/validations/seller';

interface RelistValues {
  endsAt: string;
  startPrice: string;
  bidStep: string;
}

interface RelistDialogProps {
  auction: Auction;
  defaultEndsAt: string;
  onClose: () => void;
}

export function RelistDialog({
  auction,
  defaultEndsAt,
  onClose,
}: RelistDialogProps) {
  const [relist] = useRelistAuctionMutation();

  const submit = async (
    values: RelistValues,
    helpers: FormikHelpers<RelistValues>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await relist({
        productId: auction.productId,
        endsAt: fromLocalInput(values.endsAt) ?? values.endsAt,
        startPrice: values.startPrice
          ? toMinor(parseMajor(values.startPrice))
          : undefined,
        bidStep: values.bidStep
          ? toMinor(parseMajor(values.bidStep))
          : undefined,
      }).unwrap();
      onClose();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <Formik<RelistValues>
        initialValues={{
          endsAt: defaultEndsAt,
          startPrice: String(toMajor(auction.startPrice)),
          bidStep: String(toMajor(auction.bidStep)),
        }}
        validationSchema={relistSchema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Form noValidate>
            <DialogTitle>Виставити повторно</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ pt: 1 }}>
                <FormStatusAlert />
                <FormTextField
                  name="endsAt"
                  label="Завершення"
                  type="datetime-local"
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <FormTextField
                  name="startPrice"
                  label="Стартова ціна, ₴"
                  inputMode="decimal"
                />
                <FormTextField
                  name="bidStep"
                  label="Крок ставки, ₴"
                  inputMode="decimal"
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>Скасувати</Button>
              <Button type="submit" variant="contained" loading={isSubmitting}>
                Виставити
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
}
