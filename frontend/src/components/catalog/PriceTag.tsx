import Typography, { type TypographyProps } from '@mui/material/Typography';
import { formatMoney } from '@/utils/money';

export function PriceTag({
  amount,
  ...props
}: { amount: number | null } & TypographyProps) {
  return (
    <Typography sx={{ fontWeight: 700 }} {...props}>
      {amount === null ? 'Ціну не вказано' : formatMoney(amount)}
    </Typography>
  );
}
