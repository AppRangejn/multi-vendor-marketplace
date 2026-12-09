import ShoppingCartOutlined from '@mui/icons-material/ShoppingCartOutlined';
import Badge from '@mui/material/Badge';
import IconButton from '@mui/material/IconButton';
import { Link as RouterLink } from 'react-router';
import { ROUTES } from '@/constants/routes';
import { useCart } from '@/hooks/useCart';

export function CartButton() {
  const { canShop, data } = useCart();
  if (!canShop) return null;
  const count = data?.itemsCount ?? 0;
  return (
    <IconButton
      component={RouterLink}
      to={ROUTES.CART}
      color="inherit"
      aria-label={`Кошик, товарів: ${count}`}
    >
      <Badge badgeContent={count} color="secondary" max={99}>
        <ShoppingCartOutlined />
      </Badge>
    </IconButton>
  );
}
