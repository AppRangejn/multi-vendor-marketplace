import Link from '@mui/material/Link';
import Button from '@mui/material/Button';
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
import { RelistDialog } from '@/components/seller/RelistDialog';
import {
  AUCTION_STATUS,
  AUCTION_STATUS_COLOR,
  AUCTION_STATUS_LABEL,
  type AuctionStatus,
} from '@/constants/auction';
import { productPath } from '@/constants/routes';
import {
  AUCTION_RELISTABLE_STATUSES,
  SELLER_PAGE_SIZE,
} from '@/constants/seller';
import { useGetSellerAuctionsQuery } from '@/store/api/seller.api';
import type { Auction } from '@/types/auction';
import { formatDateTime } from '@/utils/date';
import { addMs } from '@/utils/datetime';
import { formatMoney } from '@/utils/money';

const ALL = 'ALL';
const DEFAULT_RELIST_MS = 24 * 60 * 60 * 1000;

export function SellerAuctionsPage() {
  const [status, setStatus] = useState<AuctionStatus | typeof ALL>(ALL);
  const [page, setPage] = useState(1);
  const [relisting, setRelisting] = useState<{
    auction: Auction;
    endsAt: string;
  } | null>(null);
  const { data, error, refetch } = useGetSellerAuctionsQuery({
    limit: SELLER_PAGE_SIZE,
    offset: (page - 1) * SELLER_PAGE_SIZE,
    status: status === ALL ? undefined : status,
  });
  const pages = data
    ? Math.max(1, Math.ceil(data.meta.total / SELLER_PAGE_SIZE))
    : 1;

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Аукціони
      </Typography>
      <Tabs
        value={status}
        variant="scrollable"
        onChange={(_event, value: AuctionStatus | typeof ALL) => {
          setStatus(value);
          setPage(1);
        }}
      >
        <Tab value={ALL} label="Усі" />
        {Object.values(AUCTION_STATUS).map((value) => (
          <Tab key={value} value={value} label={AUCTION_STATUS_LABEL[value]} />
        ))}
      </Tabs>
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={240} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Аукціонів немає.
        </Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Аукціони">
            <TableHead>
              <TableRow>
                <TableCell>Лот</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell align="right">Поточна ціна</TableCell>
                <TableCell align="right">Ставок</TableCell>
                <TableCell>Завершення</TableCell>
                <TableCell align="right">Дії</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((auction) => (
                <TableRow key={auction.productId} hover>
                  <TableCell>
                    <Link
                      component={RouterLink}
                      to={productPath(auction.productId)}
                    >
                      {auction.title}
                    </Link>
                    {auction.round > 1 && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block' }}
                      >
                        Раунд {auction.round}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusChip
                      status={auction.status}
                      labels={AUCTION_STATUS_LABEL}
                      colors={AUCTION_STATUS_COLOR}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {formatMoney(auction.currentPrice)}
                  </TableCell>
                  <TableCell align="right">{auction.bidsCount}</TableCell>
                  <TableCell>{formatDateTime(auction.endsAt)}</TableCell>
                  <TableCell align="right">
                    {AUCTION_RELISTABLE_STATUSES.includes(auction.status) && (
                      <Button
                        size="small"
                        onClick={() =>
                          setRelisting({
                            auction,
                            endsAt: addMs(Date.now(), DEFAULT_RELIST_MS),
                          })
                        }
                      >
                        Виставити повторно
                      </Button>
                    )}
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
      {relisting && (
        <RelistDialog
          auction={relisting.auction}
          defaultEndsAt={relisting.endsAt}
          onClose={() => setRelisting(null)}
        />
      )}
    </Stack>
  );
}
