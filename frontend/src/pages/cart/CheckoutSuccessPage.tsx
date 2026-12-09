import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, Navigate, useLocation } from 'react-router';
import { ROUTES, accountOrderPath } from '@/constants/routes';
import type { Order } from '@/types/order';
import { formatMoney } from '@/utils/money';

interface SuccessState {
  order?: Order;
  sellers?: string[];
}

export function CheckoutSuccessPage() {
  const { order, sellers = [] } =
    (useLocation().state as SuccessState | null) ?? {};
  if (!order) return <Navigate to={ROUTES.ACCOUNT_ORDERS} replace />;

  return (
    <Stack
      spacing={2}
      sx={{ alignItems: 'center', textAlign: 'center', py: 6 }}
    >
      <CheckCircleOutlined color="success" sx={{ fontSize: 64 }} />
      <Typography variant="h4" component="h1">
        Замовлення оформлено
      </Typography>
      <Typography>
        Сума: <strong>{formatMoney(order.totalAmount)}</strong>
      </Typography>
      {sellers.length > 1 && (
        <Typography color="text.secondary">
          Його розділено між продавцями: {sellers.join(', ')}. Кожен відправить
          свою частину окремо.
        </Typography>
      )}
      <Typography color="text.secondary">
        Статус оплати та доставки оновлюватиметься в кабінеті в реальному часі.
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button
          component={RouterLink}
          to={accountOrderPath(order.id)}
          variant="contained"
        >
          Переглянути замовлення
        </Button>
        <Button component={RouterLink} to={ROUTES.HOME}>
          Продовжити покупки
        </Button>
      </Stack>
    </Stack>
  );
}
