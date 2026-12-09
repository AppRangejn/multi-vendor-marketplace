import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Rating from '@mui/material/Rating';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { QueryError } from '@/components/feedback/QueryError';
import { REVIEWS_PAGE_SIZE } from '@/constants/catalog';
import { useGetReviewsQuery } from '@/store/api/catalog.api';
import { formatDate } from '@/utils/date';

export function ReviewList({ productId }: { productId: string }) {
  const [limit, setLimit] = useState(REVIEWS_PAGE_SIZE);
  const { data, error, isFetching, refetch } = useGetReviewsQuery({
    productId,
    limit,
    offset: 0,
  });

  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!data) return null;
  if (data.items.length === 0) {
    return <Typography color="text.secondary">Відгуків поки немає.</Typography>;
  }

  return (
    <Stack spacing={2} divider={<Divider flexItem />}>
      {data.items.map((review) => (
        <Stack key={review.id} spacing={0.5} component="article">
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Rating value={review.rating} size="small" readOnly />
            <Typography variant="subtitle2">
              {review.author.displayName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatDate(review.createdAt)}
            </Typography>
          </Stack>
          {review.verifiedPurchase && (
            <Typography variant="caption" color="success.main">
              Підтверджена покупка
            </Typography>
          )}
          {review.text && (
            <Typography variant="body2">{review.text}</Typography>
          )}
        </Stack>
      ))}
      {data.items.length < data.meta.total && (
        <Button
          onClick={() => setLimit((current) => current + REVIEWS_PAGE_SIZE)}
          loading={isFetching}
          sx={{ alignSelf: 'center' }}
        >
          Показати ще
        </Button>
      )}
    </Stack>
  );
}
