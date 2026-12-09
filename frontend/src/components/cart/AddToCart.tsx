import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import { useState } from 'react';
import { Link as RouterLink, useLocation } from 'react-router';
import { CHECKOUT_LIMITS } from '@/constants/cart';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useSetCartItemMutation } from '@/store/api/cart.api';
import type { Product, ProductLiveState } from '@/types/catalog';
import { errorMessage } from '@/utils/api-error';
import { findLine } from '@/utils/cart';
import { QuantityStepper } from './QuantityStepper';

export function AddToCart({
  product,
  live,
}: {
  product: Product;
  live: ProductLiveState;
}) {
  const { user, isAuthenticated } = useAuth();
  const { canShop, data: cart } = useCart();
  const location = useLocation();
  const [setItem, { isLoading }] = useSetCartItemMutation();
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const inCart = findLine(cart, product.id)?.quantity ?? 0;
  const max =
    Math.min(live.stock, CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM) - inCart;

  if (!isAuthenticated) {
    return (
      <Button
        component={RouterLink}
        to={ROUTES.LOGIN}
        state={{ from: `${location.pathname}${location.search}` }}
        variant="contained"
        size="large"
      >
        Увійдіть, щоб купити
      </Button>
    );
  }
  if (user?.id === product.seller.id) {
    return <Alert severity="info">Це ваш товар.</Alert>;
  }
  if (!canShop) return null;
  if (!live.available || live.stock <= 0 || live.price === null) {
    return (
      <Button variant="contained" size="large" disabled>
        Немає в наявності
      </Button>
    );
  }

  const add = async () => {
    setError(null);
    try {
      await setItem({
        productId: product.id,
        quantity: inCart + quantity,
        preview: {
          productId: product.id,
          title: product.title,
          unitPrice: live.price ?? 0,
          availableStock: live.stock,
          sellerId: product.seller.id,
          storeName: product.seller.storeName,
        },
      }).unwrap();
      setQuantity(1);
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };

  return (
    <Stack spacing={1.5}>
      {max > 0 ? (
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <QuantityStepper
            label="Кількість"
            value={Math.min(quantity, max)}
            max={max}
            onChange={setQuantity}
          />
          <Button
            variant="contained"
            size="large"
            sx={{ flexGrow: 1 }}
            onClick={add}
            loading={isLoading}
          >
            Додати в кошик
          </Button>
        </Stack>
      ) : (
        <Alert severity="info">У кошику вже весь доступний товар.</Alert>
      )}
      {inCart > 0 && (
        <Link component={RouterLink} to={ROUTES.CART}>
          У кошику: {inCart} шт. Перейти до кошика
        </Link>
      )}
      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}
    </Stack>
  );
}
