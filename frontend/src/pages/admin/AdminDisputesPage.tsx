import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { ListPagination } from '@/components/admin/ListPagination';
import { QueryError } from '@/components/feedback/QueryError';
import { DisputeCard } from '@/components/orders/DisputeCard';
import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import {
  DISPUTE_STATUS,
  DISPUTE_STATUS_LABEL,
  type DisputeStatus,
} from '@/constants/orders';
import { adminDisputePath } from '@/constants/routes';
import { useGetAdminDisputesQuery } from '@/store/api/admin.api';

const ALL = 'ALL';

export function AdminDisputesPage() {
  const [status, setStatus] = useState<DisputeStatus | typeof ALL>(
    DISPUTE_STATUS.OPEN,
  );
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useGetAdminDisputesQuery(
    {
      status: status === ALL ? undefined : status,
      limit: ADMIN_PAGE_SIZE,
      offset: (page - 1) * ADMIN_PAGE_SIZE,
    },
    { refetchOnMountOrArgChange: true },
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Спори
      </Typography>
      <Tabs
        value={status}
        onChange={(_event, value: DisputeStatus | typeof ALL) => {
          setStatus(value);
          setPage(1);
        }}
      >
        {Object.values(DISPUTE_STATUS).map((value) => (
          <Tab key={value} value={value} label={DISPUTE_STATUS_LABEL[value]} />
        ))}
        <Tab value={ALL} label="Усі" />
      </Tabs>
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={160} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Спорів немає.
        </Typography>
      ) : (
        data.items.map((dispute) => (
          <DisputeCard
            key={dispute.id}
            dispute={dispute}
            link={{ to: adminDisputePath(dispute.id), label: 'Розглянути' }}
          />
        ))
      )}
      <ListPagination
        total={data?.meta.total}
        pageSize={ADMIN_PAGE_SIZE}
        page={page}
        onChange={setPage}
      />
    </Stack>
  );
}
