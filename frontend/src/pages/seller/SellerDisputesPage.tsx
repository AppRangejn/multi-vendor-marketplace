import Pagination from '@mui/material/Pagination';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { QueryError } from '@/components/feedback/QueryError';
import { DisputeCard } from '@/components/orders/DisputeCard';
import { DISPUTES_PAGE_SIZE } from '@/constants/orders';
import { sellerOrderPath } from '@/constants/routes';
import { useGetSellerDisputesQuery } from '@/store/api/seller.api';

export function SellerDisputesPage() {
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useGetSellerDisputesQuery({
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
      <Typography color="text.secondary">
        Спори розглядає адміністратор. Рішення та повернення коштів з’являться
        тут автоматично.
      </Typography>
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={120} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Спорів немає.
        </Typography>
      ) : (
        data.items.map((dispute) => (
          <DisputeCard
            key={dispute.id}
            dispute={dispute}
            link={{
              to: sellerOrderPath(dispute.sellerOrderId),
              label: 'До замовлення',
            }}
          />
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
