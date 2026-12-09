import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import { Form, Formik, type FormikHelpers } from 'formik';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { ADMIN_LIMITS } from '@/constants/validation';
import type { CategoryInput } from '@/types/admin';
import { errorMessage, fieldErrors } from '@/utils/api-error';
import type { FlatCategory } from '@/utils/categories';
import { categorySchema } from '@/validations/admin';

export interface CategoryFormValues {
  name: string;
  slug: string;
  parentId: string;
}

const ROOT = '';

interface CategoryDialogProps {
  title: string;
  initialValues: CategoryFormValues;
  parents: FlatCategory[];
  onSubmit: (input: CategoryInput) => Promise<unknown>;
  onClose: () => void;
}

export function CategoryDialog({
  title,
  initialValues,
  parents,
  onSubmit,
  onClose,
}: CategoryDialogProps) {
  const submit = async (
    values: CategoryFormValues,
    helpers: FormikHelpers<CategoryFormValues>,
  ) => {
    helpers.setStatus(undefined);
    try {
      await onSubmit({
        name: values.name.trim(),
        ...(values.slug.trim() ? { slug: values.slug.trim() } : {}),
        parentId: values.parentId === ROOT ? null : values.parentId,
      });
      onClose();
    } catch (error) {
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <Formik<CategoryFormValues>
        initialValues={initialValues}
        validationSchema={categorySchema}
        onSubmit={submit}
      >
        {({ isSubmitting }) => (
          <Form noValidate>
            <DialogTitle>{title}</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ pt: 1 }}>
                <FormStatusAlert />
                <FormTextField
                  name="name"
                  label="Назва"
                  slotProps={{
                    htmlInput: {
                      maxLength: ADMIN_LIMITS.CATEGORY_NAME_MAX_LENGTH,
                    },
                  }}
                />
                <FormTextField
                  name="slug"
                  label="Slug"
                  helperText="Порожньо — згенерується з назви"
                />
                <FormTextField
                  name="parentId"
                  label="Батьківська категорія"
                  select
                >
                  <MenuItem value={ROOT}>Без батьківської</MenuItem>
                  {parents.map((category) => (
                    <MenuItem
                      key={category.id}
                      value={category.id}
                      sx={{ pl: 2 + category.depth * 2 }}
                    >
                      {category.name}
                    </MenuItem>
                  ))}
                </FormTextField>
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>Скасувати</Button>
              <Button type="submit" variant="contained" loading={isSubmitting}>
                Зберегти
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
}
