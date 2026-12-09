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
import { StatCard, StatGrid } from '@/components/analytics/StatCard';
import { sellerOrderPath } from '@/constants/routes';
import {
  LEDGER_ENTRY_LABEL,
  PAYOUT_STATUS_COLOR,
  PAYOUT_STATUS_LABEL,
  SELLER_PAGE_SIZE,
} from '@/constants/seller';
import {
  useGetSellerBalanceQuery,
  useGetSellerLedgerQuery,
  useGetSellerPayoutsQuery,
} from '@/store/api/seller.api';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

const TAB = { LEDGER: 'ledger', PAYOUTS: 'payouts' } as const;
type FinanceTab = (typeof TAB)[keyof typeof TAB];

const pageArgs = (page: number) => ({
  limit: SELLER_PAGE_SIZE,
  offset: (page - 1) * SELLER_PAGE_SIZE,
});

const pageCount = (total: number | undefined) =>
  total === undefined ? 1 : Math.max(1, Math.ceil(total / SELLER_PAGE_SIZE));

function Balance() {
  const { data, error, refetch } = useGetSellerBalanceQuery();
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton variant="rounded" height={96} />;
  return (
    <StatGrid>
      <StatCard label="Баланс" value={formatMoney(data.balance)} />
      <StatCard
        label="Доступно до виплати"
        value={formatMoney(data.availableForPayout)}
      />
      <StatCard
        label="На утриманні"
        value={formatMoney(data.onHold)}
        hint="Замовлення ще не завершені"
      />
      <StatCard label="Продажі" value={formatMoney(data.grossSales)} />
      <StatCard label="Комісія" value={formatMoney(data.commission)} />
      <StatCard label="Повернення" value={formatMoney(data.refunds)} />
      <StatCard label="Виплачено" value={formatMoney(data.paidOut)} />
    </StatGrid>
  );
}

function Ledger() {
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useGetSellerLedgerQuery(pageArgs(page));
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton variant="rounded" height={240} />;
  if (data.items.length === 0)
    return <Typography color="text.secondary">Операцій ще немає.</Typography>;
  return (
    <Stack spacing={2}>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Операції">
          <TableHead>
            <TableRow>
              <TableCell>Дата</TableCell>
              <TableCell>Операція</TableCell>
              <TableCell>Замовлення</TableCell>
              <TableCell align="right">Сума</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
                <TableCell>
                  {LEDGER_ENTRY_LABEL[entry.type] ?? entry.type}
                </TableCell>
                <TableCell>
                  {entry.sellerOrderId ? (
                    <Link
                      component={RouterLink}
                      to={sellerOrderPath(entry.sellerOrderId)}
                    >
                      №{entry.sellerOrderId.slice(0, 8)}
                    </Link>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    color: entry.amount < 0 ? 'error.main' : 'success.main',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {entry.amount > 0 ? '+' : ''}
                  {formatMoney(entry.amount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {pageCount(data.meta.total) > 1 && (
        <Pagination
          count={pageCount(data.meta.total)}
          page={page}
          onChange={(_event, next) => setPage(next)}
          sx={{ alignSelf: 'center' }}
        />
      )}
    </Stack>
  );
}

function Payouts() {
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useGetSellerPayoutsQuery(pageArgs(page));
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return <Skeleton variant="rounded" height={240} />;
  if (data.items.length === 0)
    return <Typography color="text.secondary">Виплат ще не було.</Typography>;
  return (
    <Stack spacing={2}>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Виплати">
          <TableHead>
            <TableRow>
              <TableCell>Створено</TableCell>
              <TableCell>Виплачено</TableCell>
              <TableCell>Статус</TableCell>
              <TableCell align="right">Сума</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.items.map((payout) => (
              <TableRow key={payout.id}>
                <TableCell>{formatDateTime(payout.createdAt)}</TableCell>
                <TableCell>
                  {payout.paidAt ? formatDateTime(payout.paidAt) : '—'}
                </TableCell>
                <TableCell>
                  <StatusChip
                    status={payout.status}
                    labels={PAYOUT_STATUS_LABEL}
                    colors={PAYOUT_STATUS_COLOR}
                  />
                </TableCell>
                <TableCell align="right">
                  {formatMoney(payout.amount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {pageCount(data.meta.total) > 1 && (
        <Pagination
          count={pageCount(data.meta.total)}
          page={page}
          onChange={(_event, next) => setPage(next)}
          sx={{ alignSelf: 'center' }}
        />
      )}
    </Stack>
  );
}

export function SellerFinancePage() {
  const [tab, setTab] = useState<FinanceTab>(TAB.LEDGER);
  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Фінанси
      </Typography>
      <Balance />
      <Tabs value={tab} onChange={(_event, value: FinanceTab) => setTab(value)}>
        <Tab value={TAB.LEDGER} label="Операції" />
        <Tab value={TAB.PAYOUTS} label="Виплати" />
      </Tabs>
      {tab === TAB.LEDGER ? <Ledger /> : <Payouts />}
    </Stack>
  );
}
