import { ROLE } from '@/constants/roles';
import { useGetCartQuery } from '@/store/api/cart.api';
import { useAuth } from './useAuth';

export function useCanShop(): boolean {
  const { isAuthenticated, hasRole } = useAuth();
  return isAuthenticated && hasRole(ROLE.CUSTOMER);
}

export function useCart() {
  const canShop = useCanShop();
  return { canShop, ...useGetCartQuery(undefined, { skip: !canShop }) };
}
