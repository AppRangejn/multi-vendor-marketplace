import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import { useConfirmReceiptMutation } from '@/store/api/account.api';
import { errorMessage } from '@/utils/api-error';

interface ConfirmReceiptDialogProps {
  open: boolean;
  orderId: string;
  sellerOrderId: string;
  storeName: string;
  onClose: () => void;
}

export function ConfirmReceiptDialog({
  open,
  orderId,
  sellerOrderId,
  storeName,
  onClose,
}: ConfirmReceiptDialogProps) {
  const [confirmReceipt, { isLoading, error, reset }] =
    useConfirmReceiptMutation();

  const close = () => {
    reset();
    onClose();
  };

  const confirm = async () => {
    const result = await confirmReceipt({ orderId, sellerOrderId });
    if ('data' in result) close();
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="xs" fullWidth>
      <DialogTitle>Підтвердити отримання</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Ви отримали товари від «{storeName}»? Після підтвердження замовлення
          закриється, а продавець отримає оплату. Відкрити спір можна й після
          цього.
        </DialogContentText>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {errorMessage(error)}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Скасувати</Button>
        <Button variant="contained" loading={isLoading} onClick={confirm}>
          Так, отримав
        </Button>
      </DialogActions>
    </Dialog>
  );
}
