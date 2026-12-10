import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { Form, Formik } from 'formik';
import { FormTextField } from '@/components/forms/FormTextField';
import type { PeriodArgs } from '@/types/admin';
import { periodSchema } from '@/validations/admin';

interface PeriodFormProps {
  value: Required<PeriodArgs>;
  onChange: (period: Required<PeriodArgs>) => void;
}

export function PeriodForm({ value, onChange }: PeriodFormProps) {
  return (
    <Formik<Required<PeriodArgs>>
      initialValues={value}
      enableReinitialize
      validationSchema={periodSchema}
      onSubmit={(values) => onChange(values)}
    >
      <Stack
        component={Form}
        noValidate
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: 'flex-start' }}
      >
        <FormTextField
          name="from"
          label="З"
          type="date"
          size="small"
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <FormTextField
          name="to"
          label="По"
          type="date"
          size="small"
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <Button
          type="submit"
          variant="outlined"
          sx={{ flexShrink: 0, minHeight: 40, whiteSpace: 'nowrap' }}
        >
          Застосувати
        </Button>
      </Stack>
    </Formik>
  );
}
