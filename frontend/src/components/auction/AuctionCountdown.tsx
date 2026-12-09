import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useServerNow } from '@/hooks/useServerClock';
import { countdown, formatCountdown } from '@/utils/auction';

interface AuctionCountdownProps {
  label: string;
  target: string;
  offsetMs: number;
  doneLabel: string;
}

export function AuctionCountdown({
  label,
  target,
  offsetMs,
  doneLabel,
}: AuctionCountdownProps) {
  const now = useServerNow(offsetMs);
  const left = countdown(target, now);
  return (
    <Stack spacing={0.25}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        role="timer"
        sx={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {left.done ? doneLabel : formatCountdown(left)}
      </Typography>
    </Stack>
  );
}
