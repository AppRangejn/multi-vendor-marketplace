import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  DISPUTE_RESOLUTION_LABEL,
  DISPUTE_STATUS_COLOR,
  DISPUTE_STATUS_LABEL,
  SELLER_ORDER_STATUS,
  SELLER_ORDER_STATUS_COLOR,
  SELLER_ORDER_STATUS_LABEL,
} from '@/constants/orders';
import { productPath } from '@/constants/routes';
import type { CustomerSellerOrder, Dispute } from '@/types/order';
import { formatDate, formatDateTime } from '@/utils/date';
import { canOpenDispute, disputeDeadline } from '@/utils/disputes';
import { formatMoney } from '@/utils/money';
import { ConfirmReceiptDialog } from './ConfirmReceiptDialog';
import { DisputeDialog } from './DisputeDialog';
import { ReviewDialog } from './ReviewDialog';
import { StatusChip } from './StatusChip';

interface SellerOrderCardProps {
  orderId: string;
  sellerOrder: CustomerSellerOrder;
  disputes: readonly Dispute[];
  now: number;
}

export function SellerOrderCard({
  orderId,
  sellerOrder,
  disputes,
  now,
}: SellerOrderCardProps) {
  const [reviewing, setReviewing] = useState<{
    productId: string;
    title: string;
  } | null>(null);
  const [reviewed, setReviewed] = useState<ReadonlySet<string>>(new Set());
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const completed = sellerOrder.status === SELLER_ORDER_STATUS.COMPLETED;
  const shipped = sellerOrder.status === SELLER_ORDER_STATUS.SHIPPED;
  const related = disputes.filter(
    (dispute) => dispute.sellerOrderId === sellerOrder.id,
  );
  const disputable = canOpenDispute(sellerOrder, disputes, now);
  const deadline = disputeDeadline(sellerOrder);

  return (
    <Paper
      variant="outlined"
      sx={{ p: 2 }}
      component="section"
      aria-label={sellerOrder.seller.storeName}
    >
      <Stack spacing={1.5}>
        <Stack
          direction="row"
          spacing={1}
          sx={{
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <Typography
            variant="subtitle1"
            component="h2"
            sx={{ fontWeight: 600 }}
          >
            {sellerOrder.seller.storeName}
          </Typography>
          <StatusChip
            status={sellerOrder.status}
            labels={SELLER_ORDER_STATUS_LABEL}
            colors={SELLER_ORDER_STATUS_COLOR}
          />
        </Stack>

        <Stack divider={<Divider flexItem />} spacing={1}>
          {sellerOrder.items.map((item) => {
            const fullyRefunded = item.refundedQuantity >= item.quantity;
            return (
              <Stack
                key={item.id}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{
                  justifyContent: 'space-between',
                  alignItems: { sm: 'center' },
                }}
              >
                <Stack spacing={0.25}>
                  <Link
                    component={RouterLink}
                    to={productPath(item.productId)}
                    underline="hover"
                  >
                    {item.title}
                  </Link>
                  <Typography variant="body2" color="text.secondary">
                    {item.quantity} × {formatMoney(item.unitPrice)}
                    {item.refundedQuantity > 0 &&
                      ` · повернено ${item.refundedQuantity} шт.`}
                    {item.isAuctionWin && ' · виграно на аукціоні'}
                  </Typography>
                </Stack>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: 'center' }}
                >
                  {completed &&
                    !fullyRefunded &&
                    (reviewed.has(item.productId) ? (
                      <Typography variant="body2" color="success.main">
                        Відгук надіслано
                      </Typography>
                    ) : (
                      <Button
                        size="small"
                        onClick={() =>
                          setReviewing({
                            productId: item.productId,
                            title: item.title,
                          })
                        }
                      >
                        Залишити відгук
                      </Button>
                    ))}
                  <Typography
                    sx={{ fontWeight: 600, minWidth: 88, textAlign: 'right' }}
                  >
                    {formatMoney(item.lineTotal)}
                  </Typography>
                </Stack>
              </Stack>
            );
          })}
        </Stack>

        <Divider />
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            {sellerOrder.completedAt
              ? `Отримано ${formatDate(sellerOrder.completedAt)}`
              : sellerOrder.shippedAt
                ? `Відправлено ${formatDate(sellerOrder.shippedAt)}`
                : sellerOrder.cancelledAt
                  ? `Скасовано ${formatDate(sellerOrder.cancelledAt)}`
                  : ''}
          </Typography>
          <Typography variant="body2">
            Сума: <strong>{formatMoney(sellerOrder.subtotal)}</strong>
            {sellerOrder.refundedAmount > 0 &&
              ` · повернено ${formatMoney(sellerOrder.refundedAmount)}`}
          </Typography>
        </Stack>

        {shipped && (
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Button
              variant="contained"
              size="small"
              onClick={() => setConfirmOpen(true)}
            >
              Я отримав товар
            </Button>
            {sellerOrder.autoCompleteAt && (
              <Typography variant="caption" color="text.secondary">
                Інакше замовлення закриється автоматично{' '}
                {formatDate(sellerOrder.autoCompleteAt)}
              </Typography>
            )}
          </Stack>
        )}

        {sellerOrder.cancelReason && (
          <Alert severity="info">
            Причина скасування: {sellerOrder.cancelReason}
          </Alert>
        )}

        {related.map((dispute) => (
          <Alert
            key={dispute.id}
            severity={dispute.resolution === 'REJECTED' ? 'warning' : 'info'}
            action={
              <StatusChip
                status={dispute.status}
                labels={DISPUTE_STATUS_LABEL}
                colors={DISPUTE_STATUS_COLOR}
              />
            }
          >
            Спір від {formatDateTime(dispute.createdAt)}
            {dispute.resolution &&
              `: ${DISPUTE_RESOLUTION_LABEL[dispute.resolution]}`}
            {dispute.refundAmount !== null &&
              `, ${formatMoney(dispute.refundAmount)}`}
          </Alert>
        ))}

        {disputable && deadline !== null && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Button
              color="warning"
              variant="outlined"
              size="small"
              onClick={() => setDisputeOpen(true)}
            >
              Відкрити спір
            </Button>
            <Typography variant="caption" color="text.secondary">
              до {formatDate(new Date(deadline).toISOString())}
            </Typography>
          </Stack>
        )}
      </Stack>

      {reviewing && (
        <ReviewDialog
          open
          productId={reviewing.productId}
          title={reviewing.title}
          onClose={() => setReviewing(null)}
          onDone={() => {
            setReviewed((current) => new Set(current).add(reviewing.productId));
            setReviewing(null);
          }}
        />
      )}
      {confirmOpen && (
        <ConfirmReceiptDialog
          open
          orderId={orderId}
          sellerOrderId={sellerOrder.id}
          storeName={sellerOrder.seller.storeName}
          onClose={() => setConfirmOpen(false)}
        />
      )}
      {disputeOpen && (
        <DisputeDialog
          open
          sellerOrderId={sellerOrder.id}
          storeName={sellerOrder.seller.storeName}
          onClose={() => setDisputeOpen(false)}
        />
      )}
    </Paper>
  );
}
