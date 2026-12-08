import {
  ERROR_CODE,
  ORDER_STATUS,
  type OrderStatus,
  SELLER_ORDER_CLOSED_STATUSES,
  SELLER_ORDER_SHIPPED_STATUSES,
  SELLER_ORDER_STATUS,
  SELLER_ORDER_TRANSITIONS,
  type SellerOrderStatus,
} from '#common/constants/index.js';
import { ConflictStateException } from '#common/exceptions/app.exception.js';

export function aggregateOrderStatus(
  statuses: readonly SellerOrderStatus[],
): OrderStatus {
  if (statuses.every((s) => s === SELLER_ORDER_STATUS.PENDING_PAYMENT)) {
    return ORDER_STATUS.PENDING_PAYMENT;
  }

  const active = statuses.filter(
    (s) => !SELLER_ORDER_CLOSED_STATUSES.includes(s),
  );
  if (active.length === 0) {
    return statuses.includes(SELLER_ORDER_STATUS.REFUNDED)
      ? ORDER_STATUS.REFUNDED
      : ORDER_STATUS.CANCELLED;
  }
  if (active.every((s) => s === SELLER_ORDER_STATUS.COMPLETED)) {
    return ORDER_STATUS.COMPLETED;
  }
  const shipped = active.filter((s) =>
    SELLER_ORDER_SHIPPED_STATUSES.includes(s),
  );
  if (shipped.length === active.length) return ORDER_STATUS.SHIPPED;
  if (shipped.length > 0) return ORDER_STATUS.PARTIALLY_SHIPPED;
  if (active.includes(SELLER_ORDER_STATUS.PROCESSING)) {
    return ORDER_STATUS.PROCESSING;
  }
  return ORDER_STATUS.NEW;
}

export function assertSellerOrderTransition(
  from: SellerOrderStatus,
  to: SellerOrderStatus,
  allowedFrom?: readonly SellerOrderStatus[],
): void {
  const allowed =
    SELLER_ORDER_TRANSITIONS[from].includes(to) &&
    (!allowedFrom || allowedFrom.includes(from));
  if (!allowed) {
    throw new ConflictStateException(
      ERROR_CODE.INVALID_STATUS_TRANSITION,
      `A ${from} seller order cannot become ${to}`,
      { from, to },
    );
  }
}
