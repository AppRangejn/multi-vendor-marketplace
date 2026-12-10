import Alert from '@mui/material/Alert';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { SellerOrderCard } from '@/components/orders/SellerOrderCard';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  DISPUTES_LOOKUP_LIMIT,
  ORDER_STATUS,
  ORDER_STATUS_COLOR,
  ORDER_STATUS_LABEL,
} from '@/constants/orders';
import { ROUTES } from '@/constants/routes';
import { NotFoundPage } from '@/pages/errors/NotFoundPage';
import { useGetDisputesQuery, useGetOrderQuery } from '@/store/api/account.api';
import { toApiError } from '@/utils/api-error';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export function OrderDetailsPage() {
  const { orderId = '' } = useParams();
  const [now] = useState(() => Date.now());
  const { data: order, error, refetch } = useGetOrderQuery(orderId);
  const disputes = useGetDisputesQuery({
    limit: DISPUTES_LOOKUP_LIMIT,
    offset: 0,
  });

  if (error) {
    const status = toApiError(error)?.statusCode;
    if (status === 404 || status === 400) return <NotFoundPage />;
    return <QueryError error={error} onRetry={() => void refetch()} />;
  }
  if (!order) return <Skeleton variant="rounded" height={280} />;

  return (
    <Stack spacing={2.5}>
      <Breadcrumbs>
        <Link
          component={RouterLink}
          to={ROUTES.ACCOUNT_ORDERS}
          underline="hover"
          color="inherit"
        >
          Мої замовлення
        </Link>
        <Typography color="text.primary">Замовлення</Typography>
      </Breadcrumbs>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
      >
        <Stack spacing={0.5}>
          <Typography variant="h5" component="h1">
            Замовлення від {formatDateTime(order.createdAt)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            № {order.id}
          </Typography>
        </Stack>
        <Stack spacing={0.5} sx={{ alignItems: { sm: 'flex-end' } }}>
          <Typography variant="h6" component="p">
            {formatMoney(order.totalAmount)}
          </Typography>
          <StatusChip
            status={order.status}
            labels={ORDER_STATUS_LABEL}
            colors={ORDER_STATUS_COLOR}
          />
        </Stack>
      </Stack>

      {order.status === ORDER_STATUS.PENDING_PAYMENT && (
        <Alert severity="info">
          Оплата обробляється, статус оновиться автоматично.
        </Alert>
      )}
      {order.status === ORDER_STATUS.PAYMENT_FAILED && (
        <Alert severity="error">
          Оплата не пройшла. Товари повернуто в продаж.
        </Alert>
      )}
      {order.refundedAmount > 0 && (
        <Alert severity="info">
          Повернено: {formatMoney(order.refundedAmount)}
        </Alert>
      )}

      {(order.sellerOrders ?? []).map((sellerOrder) => (
        <SellerOrderCard
          key={sellerOrder.id}
          orderId={order.id}
          sellerOrder={sellerOrder}
          disputes={disputes.data?.items ?? []}
          now={now}
        />
      ))}
    </Stack>
  );
}
