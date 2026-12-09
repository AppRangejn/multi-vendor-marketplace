import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { Form, Formik } from 'formik';
import { FormTextField } from '@/components/forms/FormTextField';
import { toMajor, toMinor } from '@/utils/money';
import { priceRangeSchema } from '@/validations/catalog';

interface PriceRangeFormProps {
  minPrice?: number;
  maxPrice?: number;
  onApply: (range: { minPrice?: number; maxPrice?: number }) => void;
}

interface PriceRangeValues {
  min: string;
  max: string;
}

const show = (minor?: number) =>
  minor === undefined ? '' : String(toMajor(minor));

export function PriceRangeForm({
  minPrice,
  maxPrice,
  onApply,
}: PriceRangeFormProps) {
  return (
    <Formik<PriceRangeValues>
      initialValues={{ min: show(minPrice), max: show(maxPrice) }}
      enableReinitialize
      validationSchema={priceRangeSchema}
      onSubmit={(values) => {
        const { min, max } = priceRangeSchema.cast(values);
        onApply({
          minPrice: min === undefined ? undefined : toMinor(min),
          maxPrice: max === undefined ? undefined : toMinor(max),
        });
      }}
    >
      <Stack component={Form} noValidate spacing={1}>
        <Stack direction="row" spacing={1}>
          <FormTextField name="min" label="Від, ₴" inputMode="decimal" />
          <FormTextField name="max" label="До, ₴" inputMode="decimal" />
        </Stack>
        <Button type="submit" variant="outlined" size="small">
          Застосувати
        </Button>
      </Stack>
    </Formik>
  );
}
