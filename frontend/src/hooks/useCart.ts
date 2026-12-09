import { useSyncExternalStore } from 'react';
import { ROLE } from '@/constants/roles';
import { useGetCartQuery } from '@/store/api/cart.api';
import { type CartWritesState, cartWrites } from '@/store/api/cart-writes';
import { useAuth } from './useAuth';

export function useCanShop(): boolean {
  const { isAuthenticated, hasRole } = useAuth();
  return isAuthenticated && hasRole(ROLE.CUSTOMER);
}

export function useCart() {
  const canShop = useCanShop();
  return { canShop, ...useGetCartQuery(undefined, { skip: !canShop }) };
}

export function useCartWrites(): CartWritesState {
  return useSyncExternalStore(cartWrites.subscribe, cartWrites.snapshot);
}
