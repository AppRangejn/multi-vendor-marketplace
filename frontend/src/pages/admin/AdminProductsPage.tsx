import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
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
import { ListPagination } from '@/components/admin/ListPagination';
import { ReasonDialog } from '@/components/admin/ReasonDialog';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import { ADMIN_PAGE_SIZE } from '@/constants/admin';
import { PRODUCT_TYPE_LABEL } from '@/constants/catalog';
import { productPath } from '@/constants/routes';
import {
  PRODUCT_STATUS,
  PRODUCT_STATUS_COLOR,
  PRODUCT_STATUS_LABEL,
  type ProductStatus,
} from '@/constants/seller';
import { ADMIN_LIMITS } from '@/constants/validation';
import {
  useApproveProductMutation,
  useGetModerationProductsQuery,
  useRejectProductMutation,
} from '@/store/api/admin.api';
import type { SellerProduct } from '@/types/seller';
import { errorMessage } from '@/utils/api-error';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

const MODERATION_TABS: readonly ProductStatus[] = [
  PRODUCT_STATUS.PENDING_MODERATION,
  PRODUCT_STATUS.ACTIVE,
  PRODUCT_STATUS.REJECTED,
];

const priceOf = (product: SellerProduct) =>
  product.auction
    ? `від ${formatMoney(product.auction.startPrice)}, крок ${formatMoney(product.auction.bidStep)}`
    : product.price !== null
      ? `${formatMoney(product.price)} · ${product.stock} шт.`
      : '—';

export function AdminProductsPage() {
  const [status, setStatus] = useState<ProductStatus>(
    PRODUCT_STATUS.PENDING_MODERATION,
  );
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<SellerProduct | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approve, { isLoading: approving, originalArgs: approvingId }] =
    useApproveProductMutation();
  const [reject] = useRejectProductMutation();
  const { data, error, refetch } = useGetModerationProductsQuery(
    { status, limit: ADMIN_PAGE_SIZE, offset: (page - 1) * ADMIN_PAGE_SIZE },
    { refetchOnMountOrArgChange: true },
  );

  const approveProduct = async (id: string) => {
    setActionError(null);
    try {
      await approve(id).unwrap();
    } catch (failure) {
      setActionError(errorMessage(failure));
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Модерація товарів
      </Typography>
      <Tabs
        value={status}
        onChange={(_event, value: ProductStatus) => {
          setStatus(value);
          setPage(1);
        }}
      >
        {MODERATION_TABS.map((value) => (
          <Tab key={value} value={value} label={PRODUCT_STATUS_LABEL[value]} />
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
          Товарів немає.
        </Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Товари на модерації">
            <TableHead>
              <TableRow>
                <TableCell>Товар</TableCell>
                <TableCell>Продавець</TableCell>
                <TableCell>Категорія</TableCell>
                <TableCell>Ціна</TableCell>
                <TableCell>Оновлено</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell align="right">Дії</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((product) => (
                <TableRow key={product.id}>
                  <TableCell sx={{ maxWidth: 380 }}>
                    {product.status === PRODUCT_STATUS.ACTIVE ? (
                      <Link
                        component={RouterLink}
                        to={productPath(product.id)}
                        sx={{ fontWeight: 600 }}
                      >
                        {product.title}
                      </Link>
                    ) : (
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {product.title}
                      </Typography>
                    )}
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block' }}
                    >
                      {PRODUCT_TYPE_LABEL[product.type]}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{
                        whiteSpace: 'pre-line',
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {product.description}
                    </Typography>
                    {product.moderationNote && (
                      <Typography variant="caption" color="error.main">
                        {product.moderationNote}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{product.seller.storeName}</TableCell>
                  <TableCell>{product.category.name}</TableCell>
                  <TableCell>{priceOf(product)}</TableCell>
                  <TableCell>{formatDateTime(product.updatedAt)}</TableCell>
                  <TableCell>
                    <StatusChip
                      status={product.status}
                      labels={PRODUCT_STATUS_LABEL}
                      colors={PRODUCT_STATUS_COLOR}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {product.status === PRODUCT_STATUS.PENDING_MODERATION && (
                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ justifyContent: 'flex-end' }}
                      >
                        <Button
                          size="small"
                          variant="contained"
                          loading={approving && approvingId === product.id}
                          onClick={() => void approveProduct(product.id)}
                        >
                          Опублікувати
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          onClick={() => setRejecting(product)}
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
          title="Відхилити товар"
          text={`«${rejecting.title}». Продавець побачить коментар і зможе виправити товар.`}
          label="Коментар для продавця"
          confirmLabel="Відхилити"
          maxLength={ADMIN_LIMITS.MODERATION_NOTE_MAX_LENGTH}
          onSubmit={(note) => reject({ id: rejecting.id, note }).unwrap()}
          onClose={() => setRejecting(null)}
        />
      )}
    </Stack>
  );
}
