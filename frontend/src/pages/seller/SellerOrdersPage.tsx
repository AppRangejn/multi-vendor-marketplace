import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Pagination from '@mui/material/Pagination';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  SELLER_ORDER_STATUS_COLOR,
  SELLER_ORDER_STATUS_LABEL,
  type SellerOrderStatus,
} from '@/constants/orders';
import { WS_SERVER_EVENT } from '@/constants/realtime';
import { sellerOrderPath } from '@/constants/routes';
import {
  SELLER_PAGE_SIZE,
  SELLER_VISIBLE_ORDER_STATUSES,
} from '@/constants/seller';
import { useRealtimeEvent } from '@/realtime/hooks';
import { useGetSellerOrdersQuery } from '@/store/api/seller.api';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

const ALL = 'ALL';

export function SellerOrdersPage() {
  const [status, setStatus] = useState<SellerOrderStatus | typeof ALL>(ALL);
  const [page, setPage] = useState(1);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const { data, error, refetch } = useGetSellerOrdersQuery({
    limit: SELLER_PAGE_SIZE,
    offset: (page - 1) * SELLER_PAGE_SIZE,
    status: status === ALL ? undefined : status,
  });
  const pages = data
    ? Math.max(1, Math.ceil(data.meta.total / SELLER_PAGE_SIZE))
    : 1;

  useRealtimeEvent<{ sellerOrderId: string }>(
    WS_SERVER_EVENT.SELLER_ORDER_CREATED,
    ({ data: created }) =>
      setFresh((ids) => new Set(ids).add(created.sellerOrderId)),
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Замовлення
      </Typography>
      <Tabs
        value={status}
        variant="scrollable"
        onChange={(_event, value: SellerOrderStatus | typeof ALL) => {
          setStatus(value);
          setPage(1);
        }}
      >
        <Tab value={ALL} label="Усі" />
        {SELLER_VISIBLE_ORDER_STATUSES.map((value) => (
          <Tab
            key={value}
            value={value}
            label={SELLER_ORDER_STATUS_LABEL[value]}
          />
        ))}
      </Tabs>
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={240} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Замовлень немає.
        </Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Замовлення продавця">
            <TableHead>
              <TableRow>
                <TableCell>Замовлення</TableCell>
                <TableCell>Створено</TableCell>
                <TableCell align="right">Позицій</TableCell>
                <TableCell align="right">Сума</TableCell>
                <TableCell align="right">До виплати</TableCell>
                <TableCell>Статус</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((order) => (
                <TableRow key={order.id} hover selected={fresh.has(order.id)}>
                  <TableCell>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: 'center' }}
                    >
                      <Link
                        component={RouterLink}
                        to={sellerOrderPath(order.id)}
                      >
                        №{order.id.slice(0, 8)}
                      </Link>
                      {fresh.has(order.id) && (
                        <Chip size="small" color="success" label="Нове" />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>{formatDateTime(order.createdAt)}</TableCell>
                  <TableCell align="right">
                    {order.items.reduce((sum, item) => sum + item.quantity, 0)}
                  </TableCell>
                  <TableCell align="right">
                    {formatMoney(order.subtotal)}
                  </TableCell>
                  <TableCell align="right">
                    {formatMoney(order.netAmount)}
                  </TableCell>
                  <TableCell>
                    <StatusChip
                      status={order.status}
                      labels={SELLER_ORDER_STATUS_LABEL}
                      colors={SELLER_ORDER_STATUS_COLOR}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {pages > 1 && (
        <Pagination
          count={pages}
          page={page}
          onChange={(_event, next) => setPage(next)}
          sx={{ alignSelf: 'center' }}
        />
      )}
    </Stack>
  );
}
