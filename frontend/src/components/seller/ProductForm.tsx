import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Form, Formik, type FormikHelpers } from 'formik';
import { useRef } from 'react';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import {
  PRODUCT_TYPE,
  PRODUCT_TYPE_LABEL,
  type ProductType,
} from '@/constants/catalog';
import { PRODUCT_FORM_LIMITS } from '@/constants/validation';
import type { FlatCategory } from '@/utils/categories';
import { productFormSchema } from '@/validations/seller';

export interface ProductFormValues {
  type: ProductType;
  categoryId: string;
  title: string;
  description: string;
  price: string;
  stock: string;
  startPrice: string;
  bidStep: string;
  startsAt: string;
  endsAt: string;
}

export type SubmitIntent = 'save' | 'submit';

interface ProductFormProps {
  initialValues: ProductFormValues;
  categories: FlatCategory[];
  typeLocked: boolean;
  auctionLocked: boolean;
  canSubmitForModeration: boolean;
  onSubmit: (
    values: ProductFormValues,
    intent: SubmitIntent,
    helpers: FormikHelpers<ProductFormValues>,
  ) => Promise<void>;
}

export function ProductForm({
  initialValues,
  categories,
  typeLocked,
  auctionLocked,
  canSubmitForModeration,
  onSubmit,
}: ProductFormProps) {
  const intent = useRef<SubmitIntent>('save');
  return (
    <Formik<ProductFormValues>
      initialValues={initialValues}
      enableReinitialize
      validationSchema={productFormSchema({ auctionLocked })}
      onSubmit={(values, helpers) => onSubmit(values, intent.current, helpers)}
    >
      {({ values, setFieldValue, isSubmitting, submitForm }) => (
        <Stack component={Form} noValidate spacing={2.5}>
          <FormStatusAlert />
          <Stack spacing={1}>
            <Typography variant="subtitle2">Тип продажу</Typography>
            <RadioGroup
              row
              value={values.type}
              onChange={(event) =>
                void setFieldValue('type', event.target.value)
              }
            >
              {Object.values(PRODUCT_TYPE).map((type) => (
                <FormControlLabel
                  key={type}
                  value={type}
                  disabled={typeLocked}
                  control={<Radio />}
                  label={PRODUCT_TYPE_LABEL[type]}
                />
              ))}
            </RadioGroup>
          </Stack>
          <FormTextField
            name="title"
            label="Назва"
            slotProps={{
              htmlInput: { maxLength: PRODUCT_FORM_LIMITS.TITLE_MAX_LENGTH },
            }}
          />
          <FormTextField name="categoryId" label="Категорія" select>
            {categories.map((category) => (
              <MenuItem
                key={category.id}
                value={category.id}
                sx={{ pl: 2 + category.depth * 2 }}
              >
                {category.name}
              </MenuItem>
            ))}
          </FormTextField>
          <FormTextField
            name="description"
            label="Опис"
            multiline
            minRows={4}
            slotProps={{
              htmlInput: {
                maxLength: PRODUCT_FORM_LIMITS.DESCRIPTION_MAX_LENGTH,
              },
            }}
          />

          {values.type === PRODUCT_TYPE.FIXED_PRICE ? (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormTextField name="price" label="Ціна, ₴" inputMode="decimal" />
              <FormTextField
                name="stock"
                label="Кількість на складі"
                inputMode="numeric"
              />
            </Stack>
          ) : auctionLocked ? (
            <Alert severity="info">
              Умови аукціону можна змінити лише для чернетки, відхиленого або
              архівного лота.
            </Alert>
          ) : (
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <FormTextField
                  name="startPrice"
                  label="Стартова ціна, ₴"
                  inputMode="decimal"
                />
                <FormTextField
                  name="bidStep"
                  label="Крок ставки, ₴"
                  inputMode="decimal"
                  helperText="Мінімум 1 ₴"
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <FormTextField
                  name="startsAt"
                  label="Старт (необов’язково)"
                  type="datetime-local"
                  helperText="Порожньо — одразу після схвалення"
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <FormTextField
                  name="endsAt"
                  label="Завершення"
                  type="datetime-local"
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Stack>
            </Stack>
          )}

          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              loading={isSubmitting}
              onClick={() => {
                intent.current = 'save';
                void submitForm();
              }}
            >
              Зберегти
            </Button>
            {canSubmitForModeration && (
              <Button
                variant="contained"
                loading={isSubmitting}
                onClick={() => {
                  intent.current = 'submit';
                  void submitForm();
                }}
              >
                Зберегти і відправити на модерацію
              </Button>
            )}
          </Stack>
        </Stack>
      )}
    </Formik>
  );
}
