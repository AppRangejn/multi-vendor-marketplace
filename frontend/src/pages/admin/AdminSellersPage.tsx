import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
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
import { ListPagination } from '@/components/admin/ListPagination';
import { ReasonDialog } from '@/components/admin/ReasonDialog';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  ADMIN_PAGE_SIZE,
  SELLER_APPLICATION_STATUS_COLOR,
  SELLER_APPLICATION_STATUS_LABEL,
} from '@/constants/admin';
import {
  SELLER_APPLICATION_STATUS,
  type SellerApplicationStatus,
} from '@/constants/seller';
import { ADMIN_LIMITS } from '@/constants/validation';
import {
  useApproveSellerMutation,
  useGetSellerApplicationsQuery,
  useRejectSellerMutation,
} from '@/store/api/admin.api';
import type { AdminSellerApplication } from '@/types/admin';
import { errorMessage } from '@/utils/api-error';
import { formatDateTime } from '@/utils/date';

export function AdminSellersPage() {
  const [status, setStatus] = useState<SellerApplicationStatus>(
    SELLER_APPLICATION_STATUS.PENDING,
  );
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<AdminSellerApplication | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [approve, { isLoading: approving, originalArgs: approvingId }] =
    useApproveSellerMutation();
  const [reject] = useRejectSellerMutation();
  const { data, error, refetch } = useGetSellerApplicationsQuery(
    { status, limit: ADMIN_PAGE_SIZE, offset: (page - 1) * ADMIN_PAGE_SIZE },
    { refetchOnMountOrArgChange: true },
  );

  const approveApplication = async (userId: string) => {
    setActionError(null);
    try {
      await approve(userId).unwrap();
    } catch (failure) {
      setActionError(errorMessage(failure));
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Заявки продавців
      </Typography>
      <Tabs
        value={status}
        onChange={(_event, value: SellerApplicationStatus) => {
          setStatus(value);
          setPage(1);
        }}
      >
        {Object.values(SELLER_APPLICATION_STATUS).map((value) => (
          <Tab
            key={value}
            value={value}
            label={SELLER_APPLICATION_STATUS_LABEL[value]}
          />
        ))}
      </Tabs>
      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {error ? (
        <QueryError error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton variant="rounded" height={200} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Заявок немає.
        </Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Заявки продавців">
            <TableHead>
              <TableRow>
                <TableCell>Магазин</TableCell>
                <TableCell>Заявник</TableCell>
                <TableCell>Подано</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell align="right">Дії</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((application) => (
                <TableRow key={application.userId}>
                  <TableCell sx={{ maxWidth: 360 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {application.storeName}
                    </Typography>
                    {application.description && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', whiteSpace: 'pre-line' }}
                      >
                        {application.description}
                      </Typography>
                    )}
                    {application.rejectReason && (
                      <Typography
                        variant="caption"
                        color="error.main"
                        sx={{ display: 'block' }}
                      >
                        {application.rejectReason}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {application.user.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {application.user.email}
                    </Typography>
                  </TableCell>
                  <TableCell>{formatDateTime(application.createdAt)}</TableCell>
                  <TableCell>
                    <StatusChip
                      status={application.status}
                      labels={SELLER_APPLICATION_STATUS_LABEL}
                      colors={SELLER_APPLICATION_STATUS_COLOR}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {application.status ===
                      SELLER_APPLICATION_STATUS.PENDING && (
                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ justifyContent: 'flex-end' }}
                      >
                        <Button
                          size="small"
                          variant="contained"
                          loading={
                            approving && approvingId === application.userId
                          }
                          onClick={() =>
                            void approveApplication(application.userId)
                          }
                        >
                          Схвалити
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          onClick={() => setRejecting(application)}
                        >
                          Відхилити
                        </Button>
                      </Stack>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <ListPagination
        total={data?.meta.total}
        pageSize={ADMIN_PAGE_SIZE}
        page={page}
        onChange={setPage}
      />
      {rejecting && (
        <ReasonDialog
          title="Відхилити заявку"
          text={`Магазин «${rejecting.storeName}». Заявник побачить причину і зможе подати заявку повторно.`}
          label="Причина"
          confirmLabel="Відхилити"
          maxLength={ADMIN_LIMITS.REJECT_REASON_MAX_LENGTH}
          onSubmit={(reason) =>
            reject({ userId: rejecting.userId, reason }).unwrap()
          }
          onClose={() => setRejecting(null)}
        />
      )}
    </Stack>
  );
}
