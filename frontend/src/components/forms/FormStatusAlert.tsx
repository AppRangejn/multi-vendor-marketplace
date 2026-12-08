import Alert from '@mui/material/Alert';
import { useFormikContext } from 'formik';

export function FormStatusAlert() {
  const { status } = useFormikContext();
  return typeof status === 'string' && status.length > 0 ? (
    <Alert severity="error" role="alert">
      {status}
    </Alert>
  ) : null;
}
