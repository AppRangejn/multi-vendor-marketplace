import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { mockFetch, reply } from '@/stories/mock-fetch';
import { auction } from '@/test/fixtures';
import { fakeRealtime } from '@/test/fake-realtime';
import { authState } from '@/test/session';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { AuctionPanel } from './AuctionPanel';

const LOT = '44444444-4444-4444-8444-444444444444';
const realtime = fakeRealtime();

const serve = (lot = auction()) =>
  mockFetch((request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/bids')) {
      return reply(200, [
        {
          id: 'b2',
          amount: lot.currentPrice,
          round: 1,
          bidder: { displayName: 'О***', isMine: false },
          createdAt: new Date().toISOString(),
        },
        {
          id: 'b1',
          amount: lot.startPrice,
          round: 1,
          bidder: { displayName: 'І***', isMine: false },
          createdAt: new Date().toISOString(),
        },
      ]);
    }
    return reply(200, lot);
  });

const meta = {
  title: 'Auction/AuctionPanel',
  component: AuctionPanel,
  args: { productId: LOT },
  parameters: {
    environment: {
      realtime: realtime.client,
      preloadedState: authState(AUTH_STATUS.AUTHENTICATED),
    },
  },
  decorators: [(Story) => <div style={{ width: 420 }}>{Story()}</div>],
} satisfies Meta<typeof AuctionPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LiveBidUpdate: Story = {
  beforeEach: serve(),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('button', { name: 'Зробити ставку' }),
    ).toBeInTheDocument();
    realtime.update(`auction:${LOT}`, 9, {
      productId: LOT,
      currentPrice: 180000,
      minNextBid: 185000,
      bidsCount: 4,
    });
    await expect(
      (await canvas.findAllByText(/1\s800\s₴/)).length,
    ).toBeGreaterThan(0);
  },
};

export const Guest: Story = {
  beforeEach: serve(),
  parameters: {
    environment: {
      realtime: realtime.client,
      preloadedState: authState(AUTH_STATUS.ANONYMOUS),
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('link', { name: /Увійдіть/ }),
    ).toBeInTheDocument();
  },
};

export const Ended: Story = {
  beforeEach: serve(
    auction({
      status: 'UNSOLD',
      bidsCount: 0,
      endsAt: new Date(Date.now() - 60_000).toISOString(),
    }),
  ),
};
