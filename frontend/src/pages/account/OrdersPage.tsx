import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  ORDER_STATUS,
  ORDER_STATUS_COLOR,
  ORDER_STATUS_LABEL,
  ORDERS_PAGE_SIZE,
  type OrderStatus,
} from '@/constants/orders';
import { accountOrderPath } from '@/constants/routes';
import { useGetOrdersQuery } from '@/store/api/account.api';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

const STATUSES = new Set<string>(Object.values(ORDER_STATUS));
const ALL = '';

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get('status') ?? ALL;
  const status = STATUSES.has(rawStatus)
    ? (rawStatus as OrderStatus)
    : undefined;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const { data, error, refetch, isFetching } = useGetOrdersQuery({
    limit: ORDERS_PAGE_SIZE,
    offset: (page - 1) * ORDERS_PAGE_SIZE,
    status,
  });
  const pages = data
    ? Math.max(1, Math.ceil(data.meta.total / ORDERS_PAGE_SIZE))
    : 1;

  const update = (next: Record<string, string | undefined>) =>
    setParams((current) => {
      const result = new URLSearchParams(current);
      for (const [key, value] of Object.entries(next)) {
        if (value) result.set(key, value);
        else result.delete(key);
      }
      return result;
    });

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
      >
        <Typography variant="h5" component="h1">
          Мої замовлення
        </Typography>
        <TextField
          select
          label="Статус"
          value={status ?? ALL}
          onChange={(event) =>
            update({ status: event.target.value || undefined, page: undefined })
          }
          sx={{ minWidth: 220 }}
        >
          <MenuItem value={ALL}>Усі</MenuItem>
          {Object.values(ORDER_STATUS).map((value) => (
            <MenuItem key={value} value={value}>
              {ORDER_STATUS_LABEL[value]}
            </MenuItem>
          ))}
        </TextField>
      </Stack>

      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Stack spacing={1.5}>
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} variant="rounded" height={88} />
          ))}
        </Stack>
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Замовлень поки немає.
        </Typography>
      ) : (
        <Stack spacing={1.5} sx={{ opacity: isFetching ? 0.6 : 1 }}>
          {data.items.map((order) => (
            <Card key={order.id} variant="outlined">
              <CardActionArea
                component={RouterLink}
                to={accountOrderPath(order.id)}
              >
                <CardContent>
                  <Stack
                    direction="row"
                    spacing={2}
                    sx={{
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Stack spacing={0.5}>
                      <Typography sx={{ fontWeight: 600 }}>
                        Замовлення від {formatDateTime(order.createdAt)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Продавців: {order.sellerOrders?.length ?? 0}
                        {order.sellerOrders
                          ? ` · ${order.sellerOrders.map((part) => part.seller.storeName).join(', ')}`
                          : ''}
                      </Typography>
                    </Stack>
                    <Stack spacing={0.5} sx={{ alignItems: 'flex-end' }}>
                      <Typography sx={{ fontWeight: 700 }}>
                        {formatMoney(order.totalAmount)}
                      </Typography>
                      <StatusChip
                        status={order.status}
                        labels={ORDER_STATUS_LABEL}
                        colors={ORDER_STATUS_COLOR}
                      />
                    </Stack>
                  </Stack>
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </Stack>
      )}

      {pages > 1 && (
        <Pagination
          count={pages}
          page={Math.min(page, pages)}
          onChange={(_event, next) =>
            update({ page: next > 1 ? String(next) : undefined })
          }
          sx={{ alignSelf: 'center' }}
        />
      )}
    </Stack>
  );
}
