import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useLocation } from 'react-router';
import { PriceTag } from '@/components/catalog/PriceTag';
import { QueryError } from '@/components/feedback/QueryError';
import {
  AUCTION_STATUS,
  AUCTION_STATUS_COLOR,
  AUCTION_STATUS_LABEL,
} from '@/constants/auction';
import { ROLE } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { useLiveAuction } from '@/hooks/useLiveAuction';
import { useClockOffset } from '@/hooks/useServerClock';
import type { Auction } from '@/types/auction';
import { AuctionCheckout } from './AuctionCheckout';
import { AuctionCountdown } from './AuctionCountdown';
import { BidForm } from './BidForm';

function BidArea({ auction }: { auction: Auction }) {
  const { user, isAuthenticated, hasRole } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return (
      <Button
        component={RouterLink}
        to={ROUTES.LOGIN}
        state={{ from: `${location.pathname}${location.search}` }}
        variant="contained"
        size="large"
      >
        Увійдіть, щоб зробити ставку
      </Button>
    );
  }
  if (user?.id === auction.sellerId) {
    return (
      <Alert severity="info">
        Це ваш лот, робити ставки на нього не можна.
      </Alert>
    );
  }
  if (!hasRole(ROLE.CUSTOMER)) {
    return <Alert severity="info">Ставки доступні лише покупцям.</Alert>;
  }
  return (
    <Stack spacing={1.5}>
      {auction.leadingBidderId === user?.id && (
        <Alert severity="success">Ваша ставка лідирує.</Alert>
      )}
      <BidForm auction={auction} />
    </Stack>
  );
}

function Outcome({
  auction,
  offsetMs,
}: {
  auction: Auction;
  offsetMs: number;
}) {
  const { user } = useAuth();
  const isWinner = !!user && auction.winnerId === user.id;

  switch (auction.status) {
    case AUCTION_STATUS.SCHEDULED:
      return (
        <AuctionCountdown
          label="До старту"
          target={auction.startsAt}
          offsetMs={offsetMs}
          doneLabel="Стартує…"
        />
      );
    case AUCTION_STATUS.ACTIVE:
      return (
        <Stack spacing={2}>
          <AuctionCountdown
            label="До завершення"
            target={auction.endsAt}
            offsetMs={offsetMs}
            doneLabel="Підбиваємо підсумки…"
          />
          <BidArea auction={auction} />
        </Stack>
      );
    case AUCTION_STATUS.AWAITING_CHECKOUT:
      return (
        <Stack spacing={2}>
          {auction.checkoutDeadline && (
            <AuctionCountdown
              label={isWinner ? 'Оплатіть до' : 'Переможець має оплатити до'}
              target={auction.checkoutDeadline}
              offsetMs={offsetMs}
              doneLabel="Час на оплату вийшов"
            />
          )}
          {isWinner && <AuctionCheckout auction={auction} />}
        </Stack>
      );
    case AUCTION_STATUS.SOLD:
      return (
        <Alert severity={isWinner ? 'success' : 'info'}>
          {isWinner ? 'Ви купили цей лот.' : 'Лот продано.'}
        </Alert>
      );
    case AUCTION_STATUS.UNSOLD:
      return <Alert severity="info">Аукціон завершився без ставок.</Alert>;
    case AUCTION_STATUS.CHECKOUT_EXPIRED:
      return (
        <Alert severity="warning">
          Переможець не оплатив вчасно. Продавець може виставити лот повторно.
        </Alert>
      );
  }
}

export function AuctionPanel({ productId }: { productId: string }) {
  const {
    data: auction,
    error,
    refetch,
    fulfilledTimeStamp,
  } = useLiveAuction(productId);
  const offsetMs = useClockOffset(auction?.serverTime, fulfilledTimeStamp);

  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  if (!auction) return <Skeleton variant="rounded" height={280} />;

  return (
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Typography variant="overline">
            {auction.bidsCount > 0 ? 'Поточна ціна' : 'Стартова ціна'}
          </Typography>
          <Chip
            size="small"
            color={AUCTION_STATUS_COLOR[auction.status]}
            label={AUCTION_STATUS_LABEL[auction.status]}
          />
        </Stack>
        <PriceTag
          amount={auction.currentPrice}
          variant="h4"
          component="p"
          aria-live="polite"
        />
        <Typography variant="body2" color="text.secondary">
          Ставок: {auction.bidsCount}
          {auction.round > 1 ? ` · раунд ${auction.round}` : ''}
        </Typography>
        <Divider />
        <Outcome auction={auction} offsetMs={offsetMs} />
      </Stack>
    </Paper>
  );
}
