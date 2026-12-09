import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { ChangeBadge } from '@/components/analytics/ChangeBadge';
import { SalesChart } from '@/components/analytics/SalesChart';
import { StatCard, StatGrid } from '@/components/analytics/StatCard';
import {
  SELLER_ORDER_STATUS_LABEL,
  type SellerOrderStatus,
} from '@/constants/orders';
import { productPath } from '@/constants/routes';
import { SALES_CHART_DAYS } from '@/constants/seller';
import {
  useGetSellerDashboardQuery,
  useGetSellerSalesChartQuery,
} from '@/store/api/seller.api';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export function SellerDashboardPage() {
  const dashboard = useGetSellerDashboardQuery();
  const chart = useGetSellerSalesChartQuery(SALES_CHART_DAYS);

  if (dashboard.error) {
    return (
      <QueryError
        error={dashboard.error}
        onRetry={() => void dashboard.refetch()}
      />
    );
  }
  const data = dashboard.data;

  return (
    <Stack spacing={3}>
      <Typography variant="h5" component="h1">
        Огляд
      </Typography>
      {!data ? (
        <Skeleton variant="rounded" height={120} />
      ) : (
        <StatGrid>
          <StatCard
            label="Чистий дохід"
            value={formatMoney(data.earnings)}
            hint="за 30 днів, після комісії"
          />
          <StatCard
            label="Продажі"
            value={formatMoney(data.sales.netAmount)}
            hint={
              chart.data && (
                <ChangeBadge percent={chart.data.change.netAmount} />
              )
            }
          />
          <StatCard
            label="Замовлень"
            value={data.sales.ordersCount}
            hint={
              chart.data && (
                <ChangeBadge percent={chart.data.change.ordersCount} />
              )
            }
          />
          <StatCard label="Продано одиниць" value={data.sales.unitsSold} />
          <StatCard
            label="Комісія платформи"
            value={formatMoney(data.sales.commissionAmount)}
          />
        </StatGrid>
      )}

      {chart.data ? (
        <SalesChart data={chart.data} title="Продажі за 30 днів" />
      ) : (
        <Skeleton variant="rounded" height={320} />
      )}

      {data && (
        <Stack
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { md: '1fr 1fr' },
          }}
        >
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography
              variant="subtitle1"
              component="h2"
              sx={{ fontWeight: 600, mb: 1 }}
            >
              Замовлення за статусами
            </Typography>
            <Stack
              direction="row"
              spacing={1}
              sx={{ flexWrap: 'wrap', rowGap: 1 }}
            >
              {Object.entries(data.ordersByStatus).map(([status, count]) => (
                <Chip
                  key={status}
                  label={`${SELLER_ORDER_STATUS_LABEL[status as SellerOrderStatus] ?? status}: ${count}`}
                />
              ))}
              {Object.keys(data.ordersByStatus).length === 0 && (
                <Typography color="text.secondary">
                  Замовлень ще немає.
                </Typography>
              )}
            </Stack>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography
              variant="subtitle1"
              component="h2"
              sx={{ fontWeight: 600 }}
            >
              Найпопулярніші товари
            </Typography>
            <List dense>
              {data.topProducts.map((item) => (
                <ListItem
                  key={item.productId}
                  disableGutters
                  secondaryAction={formatMoney(item.grossAmount)}
                >
                  <ListItemText
                    primary={
                      <Link
                        component={RouterLink}
                        to={productPath(item.productId)}
                      >
                        {item.title ?? 'Товар'}
                      </Link>
                    }
                    secondary={`${item.unitsSold} шт.`}
                  />
                </ListItem>
              ))}
              {data.topProducts.length === 0 && (
                <Typography color="text.secondary">
                  Продажів за період немає.
                </Typography>
              )}
            </List>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2, gridColumn: { md: '1 / -1' } }}>
            <Typography
              variant="subtitle1"
              component="h2"
              sx={{ fontWeight: 600 }}
            >
              Активні аукціони
            </Typography>
            <List dense>
              {data.activeAuctions.map((auction) => (
                <ListItem
                  key={auction.productId}
                  disableGutters
                  secondaryAction={formatMoney(auction.currentPrice)}
                >
                  <ListItemText
                    primary={
                      <Link
                        component={RouterLink}
                        to={productPath(auction.productId)}
                      >
                        {auction.title}
                      </Link>
                    }
                    secondary={`Ставок: ${auction.bidsCount} · до ${formatDateTime(auction.endsAt)}`}
                  />
                </ListItem>
              ))}
              {data.activeAuctions.length === 0 && (
                <Typography color="text.secondary">
                  Активних аукціонів немає.
                </Typography>
              )}
            </List>
          </Paper>
        </Stack>
      )}
    </Stack>
  );
}
