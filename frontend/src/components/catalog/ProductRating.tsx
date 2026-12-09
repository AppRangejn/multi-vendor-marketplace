import Rating from '@mui/material/Rating';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ProductRating as ProductRatingValue } from '@/types/catalog';

export function ProductRating({ rating }: { rating: ProductRatingValue }) {
  if (rating.count === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Ще немає відгуків
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
      <Rating value={rating.average} precision={0.1} size="small" readOnly />
      <Typography variant="body2" color="text.secondary">
        {rating.average.toFixed(1)} ({rating.count})
      </Typography>
    </Stack>
  );
}
