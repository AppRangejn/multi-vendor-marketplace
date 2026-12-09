import ArrowBack from '@mui/icons-material/ArrowBack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import { CancelSellerOrderDialog } from '@/components/seller/CancelSellerOrderDialog';
import { RefundDialog } from '@/components/seller/RefundDialog';
import {
  SELLER_ORDER_STATUS_COLOR,
  SELLER_ORDER_STATUS_LABEL,
} from '@/constants/orders';
import { ROUTES } from '@/constants/routes';
import {
  NEXT_SELLER_ORDER_ACTION,
  REFUNDABLE_STATUSES,
  SELLER_CANCELLABLE_STATUSES,
} from '@/constants/seller';
import {
  useGetSellerOrderQuery,
  useSellerOrderActionMutation,
} from '@/store/api/seller.api';
import { errorMessage } from '@/utils/api-error';
import { formatDateTime } from '@/utils/date';
import { newIdempotencyKey } from '@/utils/idempotency';
import { formatMoney } from '@/utils/money';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
      <Typography color="text.secondary">{label}</Typography>
      <Typography>{value}</Typography>
    </Stack>
  );
}

export function SellerOrderPage() {
  const { sellerOrderId = '' } = useParams<{ sellerOrderId: string }>();
  const { data: order, error, refetch } = useGetSellerOrderQuery(sellerOrderId);
  const [runAction, { isLoading }] = useSellerOrderActionMutation();
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [refundKey, setRefundKey] = useState<string | null>(null);

  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!order) return <Skeleton variant="rounded" height={360} />;

  const next = NEXT_SELLER_ORDER_ACTION[order.status];
  const refundable =
    REFUNDABLE_STATUSES.includes(order.status) &&
    order.items.some((item) => item.quantity > item.refundedQuantity);

  const advance = async () => {
    if (!next) return;
    setActionError(null);
    try {
      await runAction({ id: order.id, action: next.action }).unwrap();
    } catch (failure) {
      setActionError(errorMessage(failure));
    }
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 900 }}>
      <Button
        component={RouterLink}
        to={ROUTES.SELLER_ORDERS}
        startIcon={<ArrowBack />}
        sx={{ alignSelf: 'flex-start' }}
      >
        До замовлень
      </Button>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Typography variant="h5" component="h1">
          Замовлення №{order.id.slice(0, 8)}
        </Typography>
        <StatusChip
          status={order.status}
          labels={SELLER_ORDER_STATUS_LABEL}
          colors={SELLER_ORDER_STATUS_COLOR}
        />
      </Stack>
      <Typography color="text.secondary">
        Створено {formatDateTime(order.createdAt)}
      </Typography>
      {order.cancelReason && (
        <Alert severity="warning">
          Причина скасування: {order.cancelReason}
        </Alert>
      )}
      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
        {next && (
          <Button
            variant="contained"
            loading={isLoading}
            onClick={() => void advance()}
          >
            {next.label}
          </Button>
        )}
        {refundable && (
          <Button
            variant="outlined"
            onClick={() => setRefundKey(newIdempotencyKey())}
          >
            Повернення коштів
          </Button>
        )}
        {SELLER_CANCELLABLE_STATUSES.includes(order.status) && (
          <Button color="error" onClick={() => setCancelling(true)}>
            Скасувати
          </Button>
        )}
      </Stack>
      <Paper variant="outlined">
        <Table size="small" aria-label="Позиції замовлення">
          <TableHead>
            <TableRow>
              <TableCell>Товар</TableCell>
              <TableCell align="right">Ціна</TableCell>
              <TableCell align="right">Кількість</TableCell>
              <TableCell align="right">Повернено</TableCell>
              <TableCell align="right">Сума</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {order.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.title}</TableCell>
                <TableCell align="right">
                  {formatMoney(item.unitPrice)}
                </TableCell>
                <TableCell align="right">{item.quantity}</TableCell>
                <TableCell align="right">
                  {item.refundedQuantity || '—'}
                </TableCell>
                <TableCell align="right">
                  {formatMoney(item.lineTotal)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      <Paper
        variant="outlined"
        sx={{ p: 2, maxWidth: 420, alignSelf: 'flex-end', width: '100%' }}
      >
        <Stack spacing={1}>
          <Row label="Сума" value={formatMoney(order.subtotal)} />
          {order.refundedAmount > 0 && (
            <Row
              label="Повернено"
              value={`−${formatMoney(order.refundedAmount)}`}
            />
          )}
          <Row
            label={`Комісія (${(order.commissionBps / 100).toLocaleString('uk-UA')}%)`}
            value={`−${formatMoney(order.commissionAmount)}`}
          />
          <Divider />
          <Row label="До виплати" value={formatMoney(order.netAmount)} />
        </Stack>
      </Paper>
      {cancelling && (
        <CancelSellerOrderDialog
          sellerOrderId={order.id}
          onClose={() => setCancelling(false)}
        />
      )}
      {refundKey && (
        <RefundDialog
          order={order}
          idempotencyKey={refundKey}
          onClose={() => setRefundKey(null)}
        />
      )}
    </Stack>
  );
}
