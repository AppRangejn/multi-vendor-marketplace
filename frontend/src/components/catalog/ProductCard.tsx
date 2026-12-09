import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import { PRODUCT_TYPE } from '@/constants/catalog';
import { productPath } from '@/constants/routes';
import { useLiveProduct } from '@/hooks/useLiveProduct';
import type { Product } from '@/types/catalog';
import { PriceTag } from './PriceTag';
import { ProductRating } from './ProductRating';
import { StockStatus } from './StockStatus';

export function ProductCard({ product }: { product: Product }) {
  const live = useLiveProduct(product);
  const auction =
    product.type === PRODUCT_TYPE.AUCTION ? product.auction : null;

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardActionArea
        component={RouterLink}
        to={productPath(product.id)}
        sx={{ height: '100%', alignItems: 'stretch', display: 'flex' }}
      >
        <CardContent
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            width: '100%',
          }}
        >
          <Typography variant="caption" color="text.secondary">
            {product.category.name}
          </Typography>
          <Typography
            variant="subtitle1"
            component="h3"
            sx={{ fontWeight: 600, lineHeight: 1.3 }}
          >
            {product.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {product.seller.storeName}
          </Typography>
          <ProductRating rating={product.rating} />
          <Stack
            direction="row"
            spacing={1}
            sx={{
              mt: 'auto',
              pt: 1,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            {auction ? (
              <>
                <PriceTag amount={auction.currentPrice} />
                <Chip
                  size="small"
                  color="secondary"
                  label={`Аукціон · ${auction.bidsCount} ставок`}
                />
              </>
            ) : (
              <>
                <PriceTag amount={live?.price ?? product.price} />
                {live && <StockStatus state={live} />}
              </>
            )}
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
