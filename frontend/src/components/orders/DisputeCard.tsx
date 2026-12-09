import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  DISPUTE_RESOLUTION_LABEL,
  DISPUTE_STATUS_COLOR,
  DISPUTE_STATUS_LABEL,
} from '@/constants/orders';
import type { Dispute } from '@/types/order';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

interface DisputeCardProps {
  dispute: Dispute;
  link: { to: string; label: string };
}

export function DisputeCard({ dispute, link }: DisputeCardProps) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1}>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Typography variant="body2" color="text.secondary">
              {formatDateTime(dispute.createdAt)}
            </Typography>
            <StatusChip
              status={dispute.status}
              labels={DISPUTE_STATUS_LABEL}
              colors={DISPUTE_STATUS_COLOR}
            />
          </Stack>
          <Typography sx={{ whiteSpace: 'pre-line' }}>
            {dispute.reason}
          </Typography>
          {dispute.resolution && (
            <Typography variant="body2">
              Рішення:{' '}
              <strong>{DISPUTE_RESOLUTION_LABEL[dispute.resolution]}</strong>
              {dispute.refundAmount !== null &&
                ` · ${formatMoney(dispute.refundAmount)}`}
              {dispute.resolutionNote && ` · ${dispute.resolutionNote}`}
            </Typography>
          )}
          <Link component={RouterLink} to={link.to}>
            {link.label}
          </Link>
        </Stack>
      </CardContent>
    </Card>
  );
}
