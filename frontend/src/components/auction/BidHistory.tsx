import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import { useAuth } from '@/hooks/useAuth';
import { useGetBidsQuery } from '@/store/api/auction.api';
import { formatDateTime } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export function BidHistory({ productId }: { productId: string }) {
  const { data } = useGetBidsQuery(productId);
  const { user } = useAuth();
  if (!data) return null;
  if (data.length === 0) {
    return (
      <Typography color="text.secondary">
        Ставок ще немає. Станьте першим!
      </Typography>
    );
  }
  return (
    <List dense disablePadding aria-label="Історія ставок">
      {data.map((bid, index) => (
        <ListItem
          key={bid.id}
          divider
          secondaryAction={
            <Typography sx={{ fontWeight: index === 0 ? 700 : 400 }}>
              {formatMoney(bid.amount)}
            </Typography>
          }
        >
          <ListItemText
            primary={bid.bidder.id === user?.id ? 'Ви' : bid.bidder.displayName}
            secondary={formatDateTime(bid.createdAt)}
          />
        </ListItem>
      ))}
    </List>
  );
}
