import { DISPUTABLE_STATUSES, DISPUTE_STATUS } from '@/constants/orders';
import { DISPUTE_RULES } from '@/constants/validation';
import type { CustomerSellerOrder, Dispute } from '@/types/order';

export const disputeDeadline = (
  sellerOrder: CustomerSellerOrder,
): number | null => {
  const since = sellerOrder.completedAt ?? sellerOrder.shippedAt;
  return since ? Date.parse(since) + DISPUTE_RULES.OPEN_WINDOW_MS : null;
};

export const activeDisputeFor = (
  sellerOrderId: string,
  disputes: readonly Dispute[],
): Dispute | undefined =>
  disputes.find(
    (dispute) =>
      dispute.sellerOrderId === sellerOrderId &&
      dispute.status !== DISPUTE_STATUS.RESOLVED,
  );

export function canOpenDispute(
  sellerOrder: CustomerSellerOrder,
  disputes: readonly Dispute[],
  now: number,
): boolean {
  const deadline = disputeDeadline(sellerOrder);
  return (
    DISPUTABLE_STATUSES.includes(sellerOrder.status) &&
    deadline !== null &&
    deadline >= now &&
    !activeDisputeFor(sellerOrder.id, disputes)
  );
}
