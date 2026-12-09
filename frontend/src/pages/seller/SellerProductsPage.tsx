import Add from '@mui/icons-material/Add';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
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
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { PRODUCT_TYPE, PRODUCT_TYPE_LABEL } from '@/constants/catalog';
import { ROUTES, productPath, sellerProductPath } from '@/constants/routes';
import {
  PRODUCT_ARCHIVABLE_STATUSES,
  PRODUCT_EDITABLE_STATUSES,
  PRODUCT_STATUS,
  PRODUCT_STATUS_COLOR,
  PRODUCT_STATUS_LABEL,
  PRODUCT_SUBMITTABLE_STATUSES,
  SELLER_PAGE_SIZE,
  type ProductStatus,
} from '@/constants/seller';
import {
  useGetSellerProductsQuery,
  useProductActionMutation,
} from '@/store/api/seller.api';
import type { SellerProduct } from '@/types/seller';
import { errorMessage } from '@/utils/api-error';
import { formatMoney } from '@/utils/money';

type Action = 'submit' | 'archive' | 'delete';

const ACTION_TEXT: Record<
  Action,
  { title: string; text: string; label: string }
> = {
  submit: {
    title: 'Відправити на модерацію?',
    text: 'Після схвалення адміністратором товар з’явиться в каталозі.',
    label: 'Відправити',
  },
  archive: {
    title: 'Перемістити в архів?',
    text: 'Товар зникне з каталогу. Його можна буде знову відправити на модерацію.',
    label: 'В архів',
  },
  delete: {
    title: 'Видалити товар?',
    text: 'Товар буде видалено без можливості відновлення.',
    label: 'Видалити',
  },
};

const ALL = 'ALL';

export function SellerProductsPage() {
  const [status, setStatus] = useState<ProductStatus | typeof ALL>(ALL);
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<{
    product: SellerProduct;
    action: Action;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [runAction, { isLoading }] = useProductActionMutation();
  const { data, error, refetch } = useGetSellerProductsQuery({
    limit: SELLER_PAGE_SIZE,
    offset: (page - 1) * SELLER_PAGE_SIZE,
    status: status === ALL ? undefined : status,
  });
  const pages = data
    ? Math.max(1, Math.ceil(data.meta.total / SELLER_PAGE_SIZE))
    : 1;

  const confirm = async () => {
    if (!pending) return;
    setActionError(null);
    try {
      await runAction({
        id: pending.product.id,
        action: pending.action,
      }).unwrap();
    } catch (failure) {
      setActionError(errorMessage(failure));
    }
    setPending(null);
  };

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Typography variant="h5" component="h1">
          Товари
        </Typography>
        <Button
          component={RouterLink}
          to={ROUTES.SELLER_PRODUCT_NEW}
          variant="contained"
          startIcon={<Add />}
        >
          Новий товар
        </Button>
      </Stack>
      <Tabs
        value={status}
        onChange={(_event, value: ProductStatus | typeof ALL) => {
          setStatus(value);
          setPage(1);
        }}
        variant="scrollable"
      >
        <Tab value={ALL} label="Усі" />
        {Object.values(PRODUCT_STATUS).map((value) => (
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
        <Skeleton variant="rounded" height={240} />
      ) : data.items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4 }}>
          Товарів немає.
        </Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Товари">
            <TableHead>
              <TableRow>
                <TableCell>Назва</TableCell>
                <TableCell>Тип</TableCell>
                <TableCell align="right">Ціна</TableCell>
                <TableCell align="right">Залишок</TableCell>
                <TableCell>Статус</TableCell>
                <TableCell align="right">Дії</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((product) => (
                <TableRow key={product.id} hover>
                  <TableCell>
                    <Stack spacing={0.5}>
                      {product.status === PRODUCT_STATUS.ACTIVE ? (
                        <Link
                          component={RouterLink}
                          to={productPath(product.id)}
                        >
                          {product.title}
                        </Link>
                      ) : (
                        <Typography variant="body2">{product.title}</Typography>
                      )}
                      {product.moderationNote &&
                        product.status === PRODUCT_STATUS.REJECTED && (
                          <Typography variant="caption" color="error.main">
                            {product.moderationNote}
                          </Typography>
                        )}
                    </Stack>
                  </TableCell>
                  <TableCell>{PRODUCT_TYPE_LABEL[product.type]}</TableCell>
                  <TableCell align="right">
                    {product.type === PRODUCT_TYPE.AUCTION && product.auction
                      ? formatMoney(product.auction.currentPrice)
                      : product.price !== null
                        ? formatMoney(product.price)
                        : '—'}
                  </TableCell>
                  <TableCell align="right">{product.stock}</TableCell>
                  <TableCell>
                    <StatusChip
                      status={product.status}
                      labels={PRODUCT_STATUS_LABEL}
                      colors={PRODUCT_STATUS_COLOR}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Stack
                      direction="row"
                      spacing={0.5}
                      sx={{ justifyContent: 'flex-end' }}
                    >
                      {PRODUCT_EDITABLE_STATUSES.includes(product.status) && (
                        <Button
                          size="small"
                          component={RouterLink}
                          to={sellerProductPath(product.id)}
                        >
                          Редагувати
                        </Button>
                      )}
                      {PRODUCT_SUBMITTABLE_STATUSES.includes(
                        product.status,
                      ) && (
                        <Button
                          size="small"
                          onClick={() =>
                            setPending({ product, action: 'submit' })
                          }
                        >
                          На модерацію
                        </Button>
                      )}
                      {PRODUCT_ARCHIVABLE_STATUSES.includes(product.status) && (
                        <Button
                          size="small"
                          color="inherit"
                          onClick={() =>
                            setPending({ product, action: 'archive' })
                          }
                        >
                          В архів
                        </Button>
                      )}
                      {product.status !== PRODUCT_STATUS.PENDING_MODERATION && (
                        <Button
                          size="small"
                          color="error"
                          onClick={() =>
                            setPending({ product, action: 'delete' })
                          }
                        >
                          Видалити
                        </Button>
                      )}
                    </Stack>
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
      {pending && (
        <ConfirmDialog
          open
          title={ACTION_TEXT[pending.action].title}
          text={`«${pending.product.title}». ${ACTION_TEXT[pending.action].text}`}
          confirmLabel={ACTION_TEXT[pending.action].label}
          danger={pending.action === 'delete'}
          loading={isLoading}
          onConfirm={() => void confirm()}
          onClose={() => setPending(null)}
        />
      )}
    </Stack>
  );
}
