import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Link from '@mui/material/Link';
import Pagination from '@mui/material/Pagination';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  DISPUTE_RESOLUTION_LABEL,
  DISPUTE_STATUS_COLOR,
  DISPUTE_STATUS_LABEL,
  DISPUTES_PAGE_SIZE,
} from '@/constants/orders';
import { accountOrderPath } from '@/constants/routes';
import { useGetDisputesQuery } from '@/store/api/account.api';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export function DisputesPage() {
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useGetDisputesQuery({
    limit: DISPUTES_PAGE_SIZE,
    offset: (page - 1) * DISPUTES_PAGE_SIZE,
  });
  const pages = data
    ? Math.max(1, Math.ceil(data.meta.total / DISPUTES_PAGE_SIZE))
    : 1;

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Спори
      </Typography>
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={120} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Спорів немає. Відкрити спір можна на сторінці замовлення протягом 14
          днів після відправлення.
        </Typography>
      ) : (
        data.items.map((dispute) => (
          <Card key={dispute.id} variant="outlined">
            <CardContent>
              <Stack spacing={1}>
                <Stack
                  direction="row"
                  sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Typography variant="body2" color="text.secondary">
                    {formatDateTime(dispute.createdAt)}
                  </Typography>
                  <StatusChip
                    status={dispute.status}
                    labels={DISPUTE_STATUS_LABEL}
                    colors={DISPUTE_STATUS_COLOR}
                  />
                </Stack>
                <Typography sx={{ whiteSpace: 'pre-line' }}>
                  {dispute.reason}
                </Typography>
                {dispute.resolution && (
                  <Typography variant="body2">
                    Рішення:{' '}
                    <strong>
                      {DISPUTE_RESOLUTION_LABEL[dispute.resolution]}
                    </strong>
                    {dispute.refundAmount !== null &&
                      ` · ${formatMoney(dispute.refundAmount)}`}
                    {dispute.resolutionNote && ` · ${dispute.resolutionNote}`}
                  </Typography>
                )}
                <Link
                  component={RouterLink}
                  to={accountOrderPath(dispute.orderId)}
                >
                  До замовлення
                </Link>
              </Stack>
            </CardContent>
          </Card>
        ))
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
