import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import type { Product } from '@/types/catalog';
import { ProductCard } from './ProductCard';

const SKELETONS = 8;

export function ProductGrid({
  products,
  loading,
}: {
  products: Product[];
  loading?: boolean;
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
      }}
    >
      {loading
        ? Array.from({ length: SKELETONS }, (_, index) => (
            <Skeleton key={index} variant="rounded" height={200} />
          ))
        : products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
    </Box>
  );
}
