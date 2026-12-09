import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { NOTIFICATION_HIDE_MS } from '@/constants/notifications';
import { WS_SERVER_EVENT } from '@/constants/realtime';
import { sellerOrderPath } from '@/constants/routes';
import { useRealtimeEvent } from '@/realtime/hooks';
import { formatMoney } from '@/utils/money';

interface SellerOrderCreated {
  sellerOrderId: string;
  subtotal: number;
}

export function NewSellerOrderToast() {
  const [order, setOrder] = useState<SellerOrderCreated | null>(null);

  useRealtimeEvent<SellerOrderCreated>(
    WS_SERVER_EVENT.SELLER_ORDER_CREATED,
    ({ data }) => setOrder(data),
  );

  return (
    <Snackbar
      key={order?.sellerOrderId}
      open={order !== null}
      autoHideDuration={NOTIFICATION_HIDE_MS}
      onClose={(_event, reason) => {
        if (reason !== 'clickaway') setOrder(null);
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
    >
      <Alert
        severity="success"
        variant="filled"
        onClose={() => setOrder(null)}
        action={
          order && (
            <Button
              color="inherit"
              size="small"
              component={RouterLink}
              to={sellerOrderPath(order.sellerOrderId)}
              onClick={() => setOrder(null)}
            >
              Відкрити
            </Button>
          )
        }
      >
        Нове замовлення{order ? ` на ${formatMoney(order.subtotal)}` : ''}
      </Alert>
    </Snackbar>
  );
}
