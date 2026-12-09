import ArrowBack from '@mui/icons-material/ArrowBack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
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
import { ResolveDisputeForm } from '@/components/admin/ResolveDisputeForm';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  DISPUTE_RESOLUTION_LABEL,
  DISPUTE_STATUS,
  DISPUTE_STATUS_COLOR,
  DISPUTE_STATUS_LABEL,
  SELLER_ORDER_STATUS_COLOR,
  SELLER_ORDER_STATUS_LABEL,
} from '@/constants/orders';
import { ROUTES } from '@/constants/routes';
import {
  useGetAdminDisputeQuery,
  useGetAdminOrderQuery,
  useResolveDisputeMutation,
  useReviewDisputeMutation,
} from '@/store/api/admin.api';
import { errorMessage } from '@/utils/api-error';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export function AdminDisputePage() {
  const { disputeId = '' } = useParams<{ disputeId: string }>();
  const disputeQuery = useGetAdminDisputeQuery(disputeId, {
    refetchOnMountOrArgChange: true,
  });
  const dispute = disputeQuery.data;
  const orderQuery = useGetAdminOrderQuery(dispute?.orderId ?? '', {
    skip: !dispute,
    refetchOnMountOrArgChange: true,
  });
  const [review, { isLoading: reviewing }] = useReviewDisputeMutation();
  const [resolve] = useResolveDisputeMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const loadError = disputeQuery.error ?? orderQuery.error;
  if (loadError)
    return (
      <QueryError
        error={loadError}
        onRetry={() => {
          void disputeQuery.refetch();
          if (dispute) void orderQuery.refetch();
        }}
      />
    );
  if (!dispute || !orderQuery.data)
    return <Skeleton variant="rounded" height={360} />;

  const sellerOrder = orderQuery.data.sellerOrders.find(
    (row) => row.id === dispute.sellerOrderId,
  );
  const active = dispute.status !== DISPUTE_STATUS.RESOLVED;

  const startReview = async () => {
    setActionError(null);
    try {
      await review(dispute.id).unwrap();
    } catch (failure) {
      setActionError(errorMessage(failure));
    }
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 900 }}>
      <Button
        component={RouterLink}
        to={ROUTES.ADMIN_DISPUTES}
        startIcon={<ArrowBack />}
        sx={{ alignSelf: 'flex-start' }}
      >
        До спорів
      </Button>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Typography variant="h5" component="h1">
          Спір №{dispute.id.slice(0, 8)}
        </Typography>
        <StatusChip
          status={dispute.status}
          labels={DISPUTE_STATUS_LABEL}
          colors={DISPUTE_STATUS_COLOR}
        />
      </Stack>
      <Typography color="text.secondary">
        Відкрито {formatDateTime(dispute.createdAt)} · замовлення №
        {dispute.orderId.slice(0, 8)}
      </Typography>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle2" gutterBottom>
          Скарга покупця
        </Typography>
        <Typography sx={{ whiteSpace: 'pre-line' }}>
          {dispute.reason}
        </Typography>
      </Paper>
      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {sellerOrder ? (
        <Paper variant="outlined">
          <Stack
            direction="row"
            spacing={1}
            sx={{ p: 2, alignItems: 'center' }}
          >
            <Typography variant="subtitle2">Суб-замовлення продавця</Typography>
            <StatusChip
              status={sellerOrder.status}
              labels={SELLER_ORDER_STATUS_LABEL}
              colors={SELLER_ORDER_STATUS_COLOR}
            />
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ ml: 'auto' }}
            >
              Сума {formatMoney(sellerOrder.subtotal)}
              {sellerOrder.refundedAmount > 0 &&
                ` · повернено ${formatMoney(sellerOrder.refundedAmount)}`}
            </Typography>
          </Stack>
          <Table size="small" aria-label="Позиції суб-замовлення">
            <TableHead>
              <TableRow>
                <TableCell>Товар</TableCell>
                <TableCell align="right">Ціна</TableCell>
                <TableCell align="right">Кількість</TableCell>
                <TableCell align="right">Повернено</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sellerOrder.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{item.title}</TableCell>
                  <TableCell align="right">
                    {formatMoney(item.unitPrice)}
                  </TableCell>
                  <TableCell align="right">{item.quantity}</TableCell>
                  <TableCell align="right">
                    {item.refundedQuantity || '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      ) : (
        <Alert severity="warning">Суб-замовлення не знайдено.</Alert>
      )}
      {dispute.resolution ? (
        <Alert severity="success">
          Рішення:{' '}
          <strong>{DISPUTE_RESOLUTION_LABEL[dispute.resolution]}</strong>
          {dispute.refundAmount !== null &&
            ` · повернено ${formatMoney(dispute.refundAmount)}`}
          {dispute.resolutionNote && ` · ${dispute.resolutionNote}`}
        </Alert>
      ) : null}
      {dispute.status === DISPUTE_STATUS.OPEN && (
        <Button
          variant="outlined"
          loading={reviewing}
          onClick={() => void startReview()}
          sx={{ alignSelf: 'flex-start' }}
        >
          Взяти на розгляд
        </Button>
      )}
      {active && sellerOrder && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography
            variant="subtitle1"
            component="h2"
            gutterBottom
            sx={{ fontWeight: 600 }}
          >
            Рішення
          </Typography>
          <ResolveDisputeForm
            sellerOrder={sellerOrder}
            onSubmit={(body) => resolve({ id: dispute.id, body }).unwrap()}
          />
        </Paper>
      )}
    </Stack>
  );
}
