import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { apiError, mockFetch, reply } from '@/stories/mock-fetch';
import { auction } from '@/test/fixtures';
import { BidForm } from './BidForm';

const lot = auction();

const meta = {
  title: 'Auction/BidForm',
  component: BidForm,
  args: { auction: lot, onPlaced: fn() },
  decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
} satisfies Meta<typeof BidForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Accepted: Story = {
  beforeEach: mockFetch(async (request) => {
    const { amount } = (await request.json()) as { amount: number };
    return reply(201, {
      bid: {
        id: 'b1',
        amount,
        round: 1,
        bidder: { displayName: 'В***', isMine: true },
        createdAt: new Date().toISOString(),
      },
      auction: {
        ...lot,
        currentPrice: amount,
        minNextBid: amount + lot.bidStep,
        bidsCount: lot.bidsCount + 1,
      },
    });
  }),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText('Ваша ставка, ₴'), '1300');
    await userEvent.click(
      canvas.getByRole('button', { name: 'Зробити ставку' }),
    );
    await waitFor(() => expect(args.onPlaced).toHaveBeenCalled());
    await expect(canvas.getByLabelText('Ваша ставка, ₴')).toHaveValue('');
  },
};

export const BelowMinimum: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText('Ваша ставка, ₴'), '1000');
    await userEvent.click(
      canvas.getByRole('button', { name: 'Зробити ставку' }),
    );
    await waitFor(() =>
      expect(canvas.getByLabelText('Ваша ставка, ₴')).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    await expect(args.onPlaced).not.toHaveBeenCalled();
  },
};

export const Outbid: Story = {
  beforeEach: mockFetch(() => apiError(409, 'BID_TOO_LOW')),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText('Ваша ставка, ₴'), '1250');
    await userEvent.click(
      canvas.getByRole('button', { name: 'Зробити ставку' }),
    );
    await expect(
      await canvas.findByText('Ставку вже перебили. Мінімальна сума оновлена.'),
    ).toBeInTheDocument();
  },
};
