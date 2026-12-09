import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { QuantityStepper } from '@/components/cart/QuantityStepper';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import {
  DISPUTE_RESOLUTION,
  DISPUTE_RESOLUTION_LABEL,
  type DisputeResolution,
} from '@/constants/orders';
import { ADMIN_LIMITS } from '@/constants/validation';
import type { ResolveDisputeInput } from '@/types/admin';
import type { SellerOrder } from '@/types/seller';
import { errorMessage } from '@/utils/api-error';
import { formatMoney } from '@/utils/money';
import { resolveDisputeSchema } from '@/validations/admin';

interface ResolveValues {
  resolution: DisputeResolution;
  note: string;
  restock: boolean;
  quantities: number[];
}

interface ResolveDisputeFormProps {
  sellerOrder: SellerOrder;
  onSubmit: (input: ResolveDisputeInput) => Promise<unknown>;
}

export function ResolveDisputeForm({
  sellerOrder,
  onSubmit,
}: ResolveDisputeFormProps) {
  const lines = sellerOrder.items.filter(
    (item) => item.quantity > item.refundedQuantity,
  );
  const remaining = lines.reduce(
    (sum, item) =>
      sum + item.unitPrice * (item.quantity - item.refundedQuantity),
    0,
  );

  const submit = async (
    values: ResolveValues,
    helpers: FormikHelpers<ResolveValues>,
  ) => {
    helpers.setStatus(undefined);
    const refunds = values.resolution !== DISPUTE_RESOLUTION.REJECTED;
    try {
      await onSubmit({
        resolution: values.resolution,
        note: values.note.trim(),
        ...(refunds ? { restock: values.restock } : {}),
        ...(values.resolution === DISPUTE_RESOLUTION.PARTIAL_REFUND
          ? {
              items: lines
                .map((item, index) => ({
                  itemId: item.id,
                  quantity: values.quantities[index] ?? 0,
                }))
                .filter((line) => line.quantity > 0),
            }
          : {}),
      });
    } catch (error) {
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Formik<ResolveValues>
      initialValues={{
        resolution: DISPUTE_RESOLUTION.FULL_REFUND,
        note: '',
        restock: false,
        quantities: lines.map(() => 0),
      }}
      validationSchema={resolveDisputeSchema}
      onSubmit={submit}
    >
      {({ values, errors, submitCount, setFieldValue, isSubmitting }) => {
        const partialAmount = lines.reduce(
          (sum, item, index) =>
            sum + item.unitPrice * (values.quantities[index] ?? 0),
          0,
        );
        const amount =
          values.resolution === DISPUTE_RESOLUTION.FULL_REFUND
            ? remaining
            : values.resolution === DISPUTE_RESOLUTION.PARTIAL_REFUND
              ? partialAmount
              : 0;
        return (
          <Stack component={Form} noValidate spacing={2}>
            <FormStatusAlert />
            <RadioGroup
              aria-label="Рішення"
              value={values.resolution}
              onChange={(event) =>
                void setFieldValue('resolution', event.target.value)
              }
            >
              {Object.values(DISPUTE_RESOLUTION).map((resolution) => (
                <FormControlLabel
                  key={resolution}
                  value={resolution}
                  control={<Radio />}
                  label={DISPUTE_RESOLUTION_LABEL[resolution]}
                  disabled={
                    resolution !== DISPUTE_RESOLUTION.REJECTED &&
                    lines.length === 0
                  }
                />
              ))}
            </RadioGroup>
            {values.resolution === DISPUTE_RESOLUTION.PARTIAL_REFUND &&
              lines.map((item, index) => {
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
            {values.resolution !== DISPUTE_RESOLUTION.REJECTED && (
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
            )}
            <FormTextField
              name="note"
              label="Коментар до рішення"
              multiline
              minRows={3}
              slotProps={{
                htmlInput: { maxLength: ADMIN_LIMITS.DISPUTE_NOTE_MAX_LENGTH },
              }}
            />
            <Typography variant="subtitle1">
              Покупцю буде повернено: {formatMoney(amount)}
            </Typography>
            <Button
              type="submit"
              variant="contained"
              loading={isSubmitting}
              sx={{ alignSelf: 'flex-start' }}
            >
              Винести рішення
            </Button>
          </Stack>
        );
      }}
    </Formik>
  );
}
