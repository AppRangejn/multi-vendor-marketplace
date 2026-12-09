import Breadcrumbs from '@mui/material/Breadcrumbs';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useParams } from 'react-router';
import { PriceTag } from '@/components/catalog/PriceTag';
import { ProductRating } from '@/components/catalog/ProductRating';
import { StockStatus } from '@/components/catalog/StockStatus';
import { QueryError } from '@/components/feedback/QueryError';
import { ReviewList } from '@/components/product/ReviewList';
import { SimilarProducts } from '@/components/product/SimilarProducts';
import {
  CATALOG_PARAM,
  PRODUCT_TYPE,
  PRODUCT_TYPE_LABEL,
} from '@/constants/catalog';
import { ROUTES } from '@/constants/routes';
import { useLiveProduct } from '@/hooks/useLiveProduct';
import { NotFoundPage } from '@/pages/errors/NotFoundPage';
import { useGetProductQuery } from '@/store/api/catalog.api';
import { formatDateTime } from '@/utils/date';
import { toApiError } from '@/utils/api-error';

const catalogLink = (param: string, value: string) =>
  `${ROUTES.HOME}?${new URLSearchParams({ [param]: value }).toString()}`;

export function ProductPage() {
  const { productId = '' } = useParams();
  const { data: product, error, refetch } = useGetProductQuery(productId);
  const live = useLiveProduct(product);

  if (error) {
    const status = toApiError(error)?.statusCode;
    if (status === 404 || status === 400) return <NotFoundPage />;
    return <QueryError error={error} onRetry={() => void refetch()} />;
  }
  if (!product || !live) {
    return (
      <Stack spacing={2}>
        <Skeleton width="40%" />
        <Skeleton variant="rounded" height={240} />
      </Stack>
    );
  }

  const auction =
    product.type === PRODUCT_TYPE.AUCTION ? product.auction : null;

  return (
    <Stack spacing={4}>
      <Breadcrumbs aria-label="Навігація">
        <Link
          component={RouterLink}
          to={ROUTES.HOME}
          underline="hover"
          color="inherit"
        >
          Каталог
        </Link>
        <Link
          component={RouterLink}
          to={catalogLink(CATALOG_PARAM.CATEGORY, product.category.id)}
          underline="hover"
          color="inherit"
        >
          {product.category.name}
        </Link>
        <Typography color="text.primary">{product.title}</Typography>
      </Breadcrumbs>

      <Box
        sx={{
          display: 'grid',
          gap: 4,
          gridTemplateColumns: { md: '1fr 340px' },
        }}
      >
        <Stack spacing={2}>
          <Typography variant="h4" component="h1">
            {product.title}
          </Typography>
          <Stack
            direction="row"
            spacing={2}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <ProductRating rating={product.rating} />
            <Chip size="small" label={PRODUCT_TYPE_LABEL[product.type]} />
          </Stack>
          <Typography sx={{ whiteSpace: 'pre-line' }}>
            {product.description}
          </Typography>
        </Stack>

        <Paper variant="outlined" sx={{ p: 3, alignSelf: 'start' }}>
          <Stack spacing={2}>
            {auction ? (
              <>
                <Typography variant="overline">Поточна ціна</Typography>
                <PriceTag
                  amount={auction.currentPrice}
                  variant="h4"
                  component="p"
                />
                <Typography variant="body2" color="text.secondary">
                  Ставок: {auction.bidsCount} · мінімальна наступна{' '}
                  <PriceTag
                    amount={auction.minNextBid}
                    component="span"
                    variant="body2"
                  />
                </Typography>
                <Typography variant="body2">
                  Завершення: {formatDateTime(auction.endsAt)}
                </Typography>
              </>
            ) : (
              <>
                <PriceTag amount={live.price} variant="h4" component="p" />
                <Box aria-live="polite">
                  <StockStatus state={live} />
                </Box>
              </>
            )}
            <Divider />
            <Stack spacing={0.5}>
              <Typography variant="caption" color="text.secondary">
                Продавець
              </Typography>
              <Link
                component={RouterLink}
                to={catalogLink(CATALOG_PARAM.SELLER, product.seller.id)}
              >
                {product.seller.storeName}
              </Link>
            </Stack>
          </Stack>
        </Paper>
      </Box>

      <Stack spacing={2} component="section" aria-labelledby="reviews-title">
        <Typography id="reviews-title" variant="h5" component="h2">
          Відгуки
        </Typography>
        <ReviewList productId={product.id} />
      </Stack>

      <SimilarProducts productId={product.id} />
    </Stack>
  );
}
