import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect } from 'react';
import { Link as RouterLink } from 'react-router';
import { CartSellerGroup } from '@/components/cart/CartSellerGroup';
import { CheckoutSummary } from '@/components/cart/CheckoutSummary';
import { QueryError } from '@/components/feedback/QueryError';
import { ROUTES } from '@/constants/routes';
import { useCart, useCartWrites } from '@/hooks/useCart';
import { useClearCartMutation } from '@/store/api/cart.api';
import { cartWrites } from '@/store/api/cart-writes';
import { errorMessage } from '@/utils/api-error';

export function CartPage() {
  const { data: cart, error, refetch, isFetching } = useCart();
  const [clearCart] = useClearCartMutation();
  const writes = useCartWrites();

  useEffect(() => {
    cartWrites.dismissFailure();
    return cartWrites.dismissFailure;
  }, []);

  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!cart) return <Skeleton variant="rounded" height={240} />;

  if (cart.sellers.length === 0) {
    return (
      <Stack
        spacing={2}
        sx={{ alignItems: 'center', py: 8, textAlign: 'center' }}
      >
        <Typography variant="h5" component="h1">
          Кошик порожній
        </Typography>
        <Typography color="text.secondary">
          Додайте товари з каталогу.
        </Typography>
        <Button component={RouterLink} to={ROUTES.HOME} variant="contained">
          До каталогу
        </Button>
      </Stack>
    );
  }

  return (
    <Stack spacing={3}>
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Typography variant="h4" component="h1">
          Кошик
        </Typography>
        <Button color="inherit" onClick={() => void clearCart()}>
          Очистити
        </Button>
      </Stack>
      {writes.failure !== null && (
        <Alert
          severity="error"
          role="alert"
          onClose={cartWrites.dismissFailure}
        >
          Не вдалося оновити кошик. {errorMessage(writes.failure)}
        </Alert>
      )}
      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { md: '1fr 340px' },
        }}
      >
        <Stack spacing={2}>
          {cart.sellers.map((group) => (
            <CartSellerGroup key={group.sellerId} group={group} />
          ))}
        </Stack>
        <CheckoutSummary cart={cart} busy={isFetching || writes.pending > 0} />
      </Box>
    </Stack>
  );
}
