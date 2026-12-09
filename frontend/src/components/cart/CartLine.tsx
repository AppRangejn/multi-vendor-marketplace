import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import {
  CART_ITEM_PROBLEM,
  CART_ITEM_PROBLEM_TEXT,
  CHECKOUT_LIMITS,
} from '@/constants/cart';
import { API_TAG } from '@/constants/api';
import { WS_CHANNEL } from '@/constants/realtime';
import { productPath } from '@/constants/routes';
import { useAppDispatch } from '@/hooks/store';
import { useLiveChannel } from '@/realtime/hooks';
import { baseApi } from '@/store/api/base.api';
import {
  useRemoveCartItemMutation,
  useSetCartItemMutation,
} from '@/store/api/cart.api';
import type { CartItem } from '@/types/cart';
import type { ProductLiveData } from '@/types/realtime';
import { formatMoney } from '@/utils/money';
import { QuantityStepper } from './QuantityStepper';

export function CartLine({ item }: { item: CartItem }) {
  const dispatch = useAppDispatch();
  const [setItem] = useSetCartItemMutation();
  const [removeItem] = useRemoveCartItemMutation();
  const max = Math.min(
    item.availableStock,
    CHECKOUT_LIMITS.MAX_QUANTITY_PER_ITEM,
  );

  const resync = (data: Partial<ProductLiveData>) => {
    const changed =
      data.available === false ||
      (data.stock !== undefined && data.stock < item.quantity) ||
      (data.stock !== undefined && data.stock !== item.availableStock) ||
      (data.price !== undefined && data.price !== item.unitPrice);
    if (changed) dispatch(baseApi.util.invalidateTags([API_TAG.CART]));
  };

  useLiveChannel<ProductLiveData & { version: number }, ProductLiveData>(
    WS_CHANNEL.PRODUCT,
    item.productId,
    { onUpdate: (message) => resync(message.data) },
  );

  return (
    <Stack spacing={1} component="li" sx={{ listStyle: 'none', py: 1.5 }}>
      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          alignItems: 'center',
          gridTemplateColumns: { xs: '1fr auto', sm: '1fr auto auto auto' },
        }}
      >
        <Stack spacing={0.25} sx={{ minWidth: 0 }}>
          <Link
            component={RouterLink}
            to={productPath(item.productId)}
            underline="hover"
          >
            {item.title}
          </Link>
          <Typography variant="body2" color="text.secondary">
            {formatMoney(item.unitPrice)} за шт.
          </Typography>
        </Stack>
        <QuantityStepper
          label={`Кількість: ${item.title}`}
          value={item.quantity}
          max={Math.max(max, item.quantity)}
          disabled={item.problem === CART_ITEM_PROBLEM.UNAVAILABLE}
          onChange={(quantity) =>
            void setItem({ productId: item.productId, quantity })
          }
        />
        <Typography sx={{ fontWeight: 600, minWidth: 96, textAlign: 'right' }}>
          {formatMoney(item.lineTotal)}
        </Typography>
        <IconButton
          aria-label={`Видалити ${item.title}`}
          onClick={() => void removeItem(item.productId)}
        >
          <DeleteOutlined />
        </IconButton>
      </Box>
      {item.problem && (
        <Alert
          severity="warning"
          action={
            item.problem === CART_ITEM_PROBLEM.INSUFFICIENT_STOCK &&
            item.availableStock > 0 ? (
              <Button
                color="inherit"
                size="small"
                onClick={() =>
                  void setItem({
                    productId: item.productId,
                    quantity: item.availableStock,
                  })
                }
              >
                Залишити {item.availableStock}
              </Button>
            ) : (
              <Button
                color="inherit"
                size="small"
                onClick={() => void removeItem(item.productId)}
              >
                Видалити
              </Button>
            )
          }
        >
          {CART_ITEM_PROBLEM_TEXT[item.problem]}
          {item.problem === CART_ITEM_PROBLEM.INSUFFICIENT_STOCK &&
            ` Доступно: ${item.availableStock} шт.`}
        </Alert>
      )}
    </Stack>
  );
}
