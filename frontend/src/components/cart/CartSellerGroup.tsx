import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { CartSellerGroup as Group } from '@/types/cart';
import { formatMoney } from '@/utils/money';
import { CartLine } from './CartLine';

export function CartSellerGroup({ group }: { group: Group }) {
  return (
    <Paper
      variant="outlined"
      sx={{ px: 2, py: 1.5 }}
      component="section"
      aria-label={group.storeName}
    >
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}
      >
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
          {group.storeName}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Разом у продавця: {formatMoney(group.subtotal)}
        </Typography>
      </Stack>
      <Stack component="ul" divider={<Divider flexItem />} sx={{ m: 0, p: 0 }}>
        {group.items.map((item) => (
          <CartLine key={item.productId} item={item} />
        ))}
      </Stack>
    </Paper>
  );
}
