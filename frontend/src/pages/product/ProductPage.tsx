import Breadcrumbs from '@mui/material/Breadcrumbs';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useParams } from 'react-router';
import { PriceTag } from '@/components/catalog/PriceTag';
import { ProductRating } from '@/components/catalog/ProductRating';
import { StockStatus } from '@/components/catalog/StockStatus';
import { AuctionPanel } from '@/components/auction/AuctionPanel';
import { BidHistory } from '@/components/auction/BidHistory';
import { AddToCart } from '@/components/cart/AddToCart';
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

        <Stack spacing={2} sx={{ alignSelf: 'start' }}>
          {auction ? (
            <AuctionPanel productId={product.id} />
          ) : (
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Stack spacing={2}>
                <PriceTag amount={live.price} variant="h4" component="p" />
                <Box aria-live="polite">
                  <StockStatus state={live} />
                </Box>
                <AddToCart product={product} live={live} />
              </Stack>
            </Paper>
          )}
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" component="p">
              Продавець
            </Typography>
            <Link
              component={RouterLink}
              to={catalogLink(CATALOG_PARAM.SELLER, product.seller.id)}
            >
              {product.seller.storeName}
            </Link>
          </Paper>
        </Stack>
      </Box>

      {auction && (
        <Stack spacing={2} component="section" aria-labelledby="bids-title">
          <Typography id="bids-title" variant="h5" component="h2">
            Історія ставок
          </Typography>
          <BidHistory productId={product.id} />
        </Stack>
      )}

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
