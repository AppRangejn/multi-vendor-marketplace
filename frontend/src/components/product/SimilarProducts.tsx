import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ProductGrid } from '@/components/catalog/ProductGrid';
import { useGetSimilarProductsQuery } from '@/store/api/catalog.api';

export function SimilarProducts({ productId }: { productId: string }) {
  const { data, isLoading } = useGetSimilarProductsQuery(productId);
  if (!isLoading && (!data || data.length === 0)) return null;
  return (
    <Stack spacing={2} component="section" aria-labelledby="similar-title">
      <Typography id="similar-title" variant="h5" component="h2">
        Схожі товари
      </Typography>
      <ProductGrid products={data ?? []} loading={isLoading} />
    </Stack>
  );
}
