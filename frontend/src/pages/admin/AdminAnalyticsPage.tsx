import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { ExportButtons } from '@/components/admin/ExportButtons';
import { ListPagination } from '@/components/admin/ListPagination';
import { PeriodForm } from '@/components/admin/PeriodForm';
import {
  RankingTable,
  type RankingColumn,
} from '@/components/admin/RankingTable';
import { SalesChart } from '@/components/analytics/SalesChart';
import { StatCard, StatGrid } from '@/components/analytics/StatCard';
import { QueryError } from '@/components/feedback/QueryError';
import { ADMIN_PAGE_SIZE, ANALYTICS_DEFAULT_DAYS } from '@/constants/admin';
import {
  useGetPlatformSalesChartQuery,
  useGetPlatformSummaryQuery,
  useGetSellerRankingQuery,
  useGetTopProductsQuery,
  useGetTopSellersQuery,
} from '@/store/api/admin.api';
import type { PeriodArgs, SellerSales } from '@/types/admin';
import type { ProductSales } from '@/types/seller';
import { formatMoney } from '@/utils/money';
import { formatRate } from '@/utils/percent';
import { lastDays } from '@/utils/period';

const UNKNOWN_STORE = 'Без назви';
const UNKNOWN_PRODUCT = 'Видалений товар';

const SELLER_COLUMNS: readonly RankingColumn<SellerSales>[] = [
  { label: 'Магазин', render: (row) => row.storeName ?? UNKNOWN_STORE },
  { label: 'Замовлень', numeric: true, render: (row) => row.ordersCount },
  {
    label: 'Продажі',
    numeric: true,
    render: (row) => formatMoney(row.netAmount),
  },
  {
    label: 'Комісія',
    numeric: true,
    render: (row) => formatMoney(row.commissionAmount),
  },
  {
    label: 'Продавцю',
    numeric: true,
    render: (row) => formatMoney(row.sellerEarnings),
  },
];

const TOP_SELLER_COLUMNS = SELLER_COLUMNS.filter(
  (column) => column.label !== 'Продавцю',
);

const PRODUCT_COLUMNS: readonly RankingColumn<ProductSales>[] = [
  { label: 'Товар', render: (row) => row.title ?? UNKNOWN_PRODUCT },
  { label: 'Продано, шт.', numeric: true, render: (row) => row.unitsSold },
  {
    label: 'Виручка',
    numeric: true,
    render: (row) => formatMoney(row.grossAmount),
  },
];

function Summary({ period }: { period: PeriodArgs }) {
  const { data, error, refetch } = useGetPlatformSummaryQuery(period, {
    refetchOnMountOrArgChange: true,
  });
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton variant="rounded" height={180} />;
  return (
    <StatGrid>
      <StatCard
        label="Виручка платформи"
        value={formatMoney(data.platformRevenue)}
        hint="Сума комісій"
      />
      <StatCard label="Продажі" value={formatMoney(data.sales.grossAmount)} />
      <StatCard
        label="Повернення"
        value={formatMoney(data.sales.refundedAmount)}
      />
      <StatCard
        label="Чисті продажі"
        value={formatMoney(data.sales.netAmount)}
      />
      <StatCard label="Замовлень продавців" value={data.sales.ordersCount} />
      <StatCard label="Продано одиниць" value={data.sales.unitsSold} />
      <StatCard
        label="Конверсія кошик → замовлення"
        value={formatRate(data.funnel.cartToOrderRate)}
        hint={`${data.funnel.ordersPaid} оплачених з ${data.funnel.cartsCreated} кошиків`}
      />
      <StatCard
        label="Успішні оплати"
        value={formatRate(data.funnel.paymentSuccessRate)}
        hint={`${data.funnel.ordersPaid} з ${data.funnel.ordersPlaced} оформлених`}
      />
    </StatGrid>
  );
}

function Chart() {
  const { data, error, refetch } = useGetPlatformSalesChartQuery(
    ANALYTICS_DEFAULT_DAYS,
    {
      refetchOnMountOrArgChange: true,
    },
  );
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton variant="rounded" height={340} />;
  return <SalesChart data={data} title="Продажі за 30 днів" />;
}

function Tops({ period }: { period: PeriodArgs }) {
  const products = useGetTopProductsQuery(period, {
    refetchOnMountOrArgChange: true,
  });
  const sellers = useGetTopSellersQuery(period, {
    refetchOnMountOrArgChange: true,
  });
  const error = products.error ?? sellers.error;
  if (error)
    return (
      <QueryError
        error={error}
        onRetry={() => {
          void products.refetch();
          void sellers.refetch();
        }}
      />
    );
  if (!products.data || !sellers.data)
    return <Skeleton variant="rounded" height={240} />;
  return (
    <Stack
      direction={{ xs: 'column', lg: 'row' }}
      spacing={2}
      sx={{ '& > *': { flex: 1 } }}
    >
      <RankingTable
        title="Топ-5 товарів"
        rows={products.data.items}
        rowKey={(row) => row.productId}
        columns={PRODUCT_COLUMNS}
        empty="Продажів за період немає."
      />
      <RankingTable
        title="Топ-5 продавців"
        rows={sellers.data.items}
        rowKey={(row) => row.sellerId}
        columns={TOP_SELLER_COLUMNS}
        empty="Продажів за період немає."
      />
    </Stack>
  );
}

function Sellers({ period }: { period: PeriodArgs }) {
  const [page, setPage] = useState(1);
  const offset = (page - 1) * ADMIN_PAGE_SIZE;
  const { data, error, refetch } = useGetSellerRankingQuery(
    { ...period, limit: ADMIN_PAGE_SIZE, offset },
    { refetchOnMountOrArgChange: true },
  );
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton variant="rounded" height={240} />;
  return (
    <Stack spacing={2}>
      <RankingTable
        title="Виручка по продавцях"
        rows={data.items}
        rowKey={(row) => row.sellerId}
        columns={SELLER_COLUMNS}
        empty="Продажів за період немає."
        offset={offset}
      />
      <ListPagination
        total={data.meta.total}
        pageSize={ADMIN_PAGE_SIZE}
        page={page}
        onChange={setPage}
      />
    </Stack>
  );
}

export function AdminAnalyticsPage() {
  const [period, setPeriod] = useState(() =>
    lastDays(ANALYTICS_DEFAULT_DAYS, Date.now()),
  );
  const key = `${period.from}:${period.to}`;

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{
          justifyContent: 'space-between',
          alignItems: { md: 'flex-start' },
        }}
      >
        <Typography variant="h5" component="h1">
          Аналітика
        </Typography>
        <ExportButtons period={period} />
      </Stack>
      <PeriodForm value={period} onChange={setPeriod} />
      <Summary period={period} />
      <Chart />
      <Tops period={period} />
      <Sellers key={key} period={period} />
    </Stack>
  );
}
