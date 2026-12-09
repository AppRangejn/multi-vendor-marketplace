import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  NOTIFICATION_HIDE_MS,
  NOTIFICATION_SEVERITY,
  NOTIFICATION_TEXT,
} from '@/constants/notifications';
import {
  NOTIFICATION_AUDIENCE,
  NOTIFICATION_KIND,
  WS_SERVER_EVENT,
} from '@/constants/realtime';
import {
  ROUTES,
  accountOrderPath,
  productPath,
  sellerOrderPath,
} from '@/constants/routes';
import { useRealtimeEvent } from '@/realtime/hooks';
import type { NotificationData } from '@/types/realtime';

interface Toast {
  id: string;
  data: NotificationData;
}

const PRODUCT_KINDS = new Set<string>([
  NOTIFICATION_KIND.AUCTION_OUTBID,
  NOTIFICATION_KIND.AUCTION_WON,
  NOTIFICATION_KIND.AUCTION_CHECKOUT_EXPIRED,
]);

function linkOf({
  kind,
  productId,
  orderId,
  sellerOrderId,
  audience,
}: NotificationData): {
  to: string;
  label: string;
} {
  if (PRODUCT_KINDS.has(kind) && typeof productId === 'string') {
    return { to: productPath(productId), label: 'До лота' };
  }
  if (kind === NOTIFICATION_KIND.DISPUTE_OPENED)
    return { to: ROUTES.SELLER_DISPUTES, label: 'До спорів' };
  if (
    kind === NOTIFICATION_KIND.DISPUTE_RESOLVED &&
    audience === NOTIFICATION_AUDIENCE.SELLER
  ) {
    return typeof sellerOrderId === 'string'
      ? { to: sellerOrderPath(sellerOrderId), label: 'До замовлення' }
      : { to: ROUTES.SELLER_DISPUTES, label: 'До спорів' };
  }
  if (kind === NOTIFICATION_KIND.SELLER_APPROVED)
    return { to: ROUTES.SELLER, label: 'Кабінет продавця' };
  if (kind === NOTIFICATION_KIND.SELLER_REJECTED)
    return { to: ROUTES.SELLER_APPLY, label: 'До заявки' };
  if (typeof orderId === 'string') {
    return { to: accountOrderPath(orderId), label: 'До замовлення' };
  }
  return { to: ROUTES.ACCOUNT, label: 'Мій кабінет' };
}

export function NotificationCenter() {
  const [queue, setQueue] = useState<Toast[]>([]);
  const [open, setOpen] = useState(true);
  const current = queue[0];

  useRealtimeEvent<NotificationData>(
    WS_SERVER_EVENT.NOTIFICATION,
    (message) => {
      if (!(message.data.kind in NOTIFICATION_TEXT)) return;
      setQueue((items) => [...items, { id: message.id, data: message.data }]);
    },
  );

  if (!current) return null;
  const link = linkOf(current.data);

  return (
    <Snackbar
      key={current.id}
      open={open}
      autoHideDuration={NOTIFICATION_HIDE_MS}
      onClose={(_event, reason) => {
        if (reason !== 'clickaway') setOpen(false);
      }}
      slotProps={{
        transition: {
          onExited: () => {
            setQueue((items) => items.slice(1));
            setOpen(true);
          },
        },
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      <Alert
        severity={NOTIFICATION_SEVERITY[current.data.kind]}
        variant="filled"
        onClose={() => setOpen(false)}
        action={
          <Button
            component={RouterLink}
            to={link.to}
            color="inherit"
            size="small"
            onClick={() => setOpen(false)}
          >
            {link.label}
          </Button>
        }
      >
        {NOTIFICATION_TEXT[current.data.kind]}
      </Alert>
    </Snackbar>
  );
}
