import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ERROR_CODE } from '@/constants/messages';
import { ROUTES } from '@/constants/routes';
import { useCheckoutMutation } from '@/store/api/cart.api';
import type { Cart } from '@/types/cart';
import { errorMessage, toApiError } from '@/utils/api-error';
import { newIdempotencyKey } from '@/utils/idempotency';
import { formatMoney } from '@/utils/money';

const RETRYABLE = new Set<string>([
  ERROR_CODE.RATE_LIMITED,
  ERROR_CODE.SERVICE_UNAVAILABLE,
  ERROR_CODE.IDEMPOTENCY_KEY_REUSED,
]);

export function CheckoutSummary({ cart, busy }: { cart: Cart; busy: boolean }) {
  const [checkout, { isLoading }] = useCheckoutMutation();
  const navigate = useNavigate();
  const attempt = useRef<{ total: number; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const keyFor = (total: number) => {
    if (attempt.current?.total !== total) {
      attempt.current = { total, key: newIdempotencyKey() };
    }
    return attempt.current.key;
  };

  const submit = async () => {
    setError(null);
    try {
      const order = await checkout({
        expectedTotal: cart.total,
        idempotencyKey: keyFor(cart.total),
      }).unwrap();
      attempt.current = null;
      await navigate(ROUTES.CHECKOUT_SUCCESS, {
        replace: true,
        state: { order, sellers: cart.sellers.map((group) => group.storeName) },
      });
    } catch (failure) {
      const code = toApiError(failure)?.code;
      if (code && !RETRYABLE.has(code)) attempt.current = null;
      setError(errorMessage(failure));
    }
  };

  return (
    <Paper
      variant="outlined"
      sx={{ p: 3, alignSelf: 'start', position: { md: 'sticky' }, top: 88 }}
    >
      <Stack spacing={2}>
        <Typography variant="h6" component="h2">
          Разом
        </Typography>
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography color="text.secondary">Товарів</Typography>
          <Typography>{cart.itemsCount}</Typography>
        </Stack>
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography color="text.secondary">Продавців</Typography>
          <Typography>{cart.sellers.length}</Typography>
        </Stack>
        <Divider />
        <Stack
          direction="row"
          sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
        >
          <Typography variant="subtitle1">До сплати</Typography>
          <Typography variant="h5" component="p" sx={{ fontWeight: 700 }}>
            {formatMoney(cart.total)}
          </Typography>
        </Stack>
        {cart.sellers.length > 1 && (
          <Typography variant="body2" color="text.secondary">
            Замовлення буде розділене на {cart.sellers.length} частини: кожен
            продавець відправляє свої товари окремо.
          </Typography>
        )}
        {!cart.checkoutReady && (
          <Alert severity="warning">
            Виправте позначені товари, щоб оформити замовлення.
          </Alert>
        )}
        {error && (
          <Alert severity="error" role="alert">
            {error}
          </Alert>
        )}
        <Button
          variant="contained"
          size="large"
          disabled={!cart.checkoutReady || busy}
          loading={isLoading}
          onClick={submit}
        >
          Оформити замовлення
        </Button>
      </Stack>
    </Paper>
  );
}
