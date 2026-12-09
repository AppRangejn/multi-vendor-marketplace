import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { QuantityStepper } from '@/components/cart/QuantityStepper';
import { useRefundSellerOrderMutation } from '@/store/api/seller.api';
import type { SellerOrder } from '@/types/seller';
import { errorMessage } from '@/utils/api-error';
import { formatMoney } from '@/utils/money';
import { refundSchema } from '@/validations/seller';

interface RefundValues {
  reason: string;
  restock: boolean;
  quantities: number[];
}

interface RefundDialogProps {
  order: SellerOrder;
  idempotencyKey: string;
  onClose: () => void;
}

export function RefundDialog({
  order,
  idempotencyKey,
  onClose,
}: RefundDialogProps) {
  const [refund] = useRefundSellerOrderMutation();
  const lines = order.items.filter(
    (item) => item.quantity > item.refundedQuantity,
  );

  const submit = async (
    values: RefundValues,
    helpers: FormikHelpers<RefundValues>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await refund({
        id: order.id,
        idempotencyKey,
        body: {
          reason: values.reason.trim(),
          restock: values.restock,
          items: lines
            .map((item, index) => ({
              itemId: item.id,
              quantity: values.quantities[index] ?? 0,
            }))
            .filter((line) => line.quantity > 0),
        },
      }).unwrap();
      onClose();
    } catch (error) {
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Formik<RefundValues>
        initialValues={{
          reason: '',
          restock: true,
          quantities: lines.map(() => 0),
        }}
        validationSchema={refundSchema}
        onSubmit={submit}
      >
        {({ values, errors, submitCount, setFieldValue, isSubmitting }) => {
          const amount = lines.reduce(
            (sum, item, index) =>
              sum + item.unitPrice * (values.quantities[index] ?? 0),
            0,
          );
          return (
            <Form noValidate>
              <DialogTitle>Повернення коштів</DialogTitle>
              <DialogContent>
                <Stack spacing={2}>
                  <FormStatusAlert />
                  {lines.map((item, index) => {
                    const available = item.quantity - item.refundedQuantity;
                    return (
                      <Stack
                        key={item.id}
                        direction="row"
                        spacing={2}
                        sx={{ alignItems: 'center' }}
                      >
                        <Stack sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="body2" noWrap>
                            {item.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatMoney(item.unitPrice)} × до {available} шт.
                          </Typography>
                        </Stack>
                        <QuantityStepper
                          value={values.quantities[index] ?? 0}
                          min={0}
                          max={available}
                          label={item.title}
                          onChange={(next) =>
                            void setFieldValue(`quantities.${index}`, next)
                          }
                        />
                      </Stack>
                    );
                  })}
                  {submitCount > 0 && typeof errors.quantities === 'string' && (
                    <FormHelperText error>{errors.quantities}</FormHelperText>
                  )}
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={values.restock}
                        onChange={(event) =>
                          void setFieldValue('restock', event.target.checked)
                        }
                      />
                    }
                    label="Повернути товар на склад"
                  />
                  <FormTextField
                    name="reason"
                    label="Причина"
                    multiline
                    minRows={2}
                  />
                  <Typography variant="subtitle1">
                    До повернення: {formatMoney(amount)}
                  </Typography>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={onClose}>Скасувати</Button>
                <Button
                  type="submit"
                  variant="contained"
                  loading={isSubmitting}
                >
                  Повернути кошти
                </Button>
              </DialogActions>
            </Form>
          );
        }}
      </Formik>
    </Dialog>
  );
}
