import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import { useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { ERROR_CODE } from '@/constants/messages';
import { accountOrderPath } from '@/constants/routes';
import { useCheckoutAuctionMutation } from '@/store/api/auction.api';
import type { Auction } from '@/types/auction';
import type { Order } from '@/types/order';
import { errorMessage, toApiError } from '@/utils/api-error';
import { newIdempotencyKey } from '@/utils/idempotency';
import { formatMoney } from '@/utils/money';

const RETRYABLE = new Set<string>([
  ERROR_CODE.RATE_LIMITED,
  ERROR_CODE.SERVICE_UNAVAILABLE,
  ERROR_CODE.IDEMPOTENCY_KEY_REUSED,
]);

export function AuctionCheckout({ auction }: { auction: Auction }) {
  const [checkout, { isLoading }] = useCheckoutAuctionMutation();
  const key = useRef<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    key.current ??= newIdempotencyKey();
    try {
      setOrder(
        await checkout({
          productId: auction.productId,
          idempotencyKey: key.current,
        }).unwrap(),
      );
    } catch (failure) {
      const code = toApiError(failure)?.code;
      if (code && !RETRYABLE.has(code)) key.current = null;
      setError(errorMessage(failure));
    }
  };

  if (order) {
    return (
      <Alert severity="success">
        Замовлення створено на суму {formatMoney(order.totalAmount)}.{' '}
        <Link component={RouterLink} to={accountOrderPath(order.id)}>
          Переглянути замовлення
        </Link>
      </Alert>
    );
  }

  return (
    <Stack spacing={1.5}>
      <Alert severity="success">Вітаємо! Ви виграли цей лот.</Alert>
      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}
      <Button
        variant="contained"
        size="large"
        onClick={submit}
        loading={isLoading}
      >
        Оформити покупку за {formatMoney(auction.currentPrice)}
      </Button>
    </Stack>
  );
}
