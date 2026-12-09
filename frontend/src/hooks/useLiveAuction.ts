import { WS_CHANNEL } from '@/constants/realtime';
import { useAppDispatch } from '@/hooks/store';
import { useLiveChannel } from '@/realtime/hooks';
import { auctionApi, useGetAuctionQuery } from '@/store/api/auction.api';
import { API_TAG } from '@/constants/api';
import type { Auction, AuctionLiveData } from '@/types/auction';
import { mergeAuction, replaceAuction } from '@/utils/auction';

export function useLiveAuction(productId: string | undefined) {
  const dispatch = useAppDispatch();
  const query = useGetAuctionQuery(productId ?? '', { skip: !productId });

  const patch = (
    next: (draft: Auction) => Auction | null,
    bidsChanged: boolean,
  ) => {
    if (!productId) return;
    dispatch(
      auctionApi.util.updateQueryData('getAuction', productId, (draft) => {
        const value = next(draft);
        if (value) Object.assign(draft, value);
      }),
    );
    if (bidsChanged) {
      dispatch(
        auctionApi.util.invalidateTags([
          { type: API_TAG.AUCTIONS, id: `${productId}:bids` },
        ]),
      );
    }
  };

  useLiveChannel<Auction, AuctionLiveData>(WS_CHANNEL.AUCTION, productId, {
    onSnapshot: (snapshot) =>
      patch(
        (draft) => replaceAuction(draft, snapshot),
        snapshot.bidsCount !== query.data?.bidsCount,
      ),
    onUpdate: (message) =>
      patch(
        (draft) => mergeAuction(draft, message.version, message.data),
        message.data.bidsCount !== undefined,
      ),
  });

  return query;
}
