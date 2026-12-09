import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { AuctionCountdown } from './AuctionCountdown';

const HOUR = 3_600_000;

const meta = {
  title: 'Auction/AuctionCountdown',
  component: AuctionCountdown,
  args: {
    label: 'До завершення',
    target: new Date(Date.now() + 26 * HOUR).toISOString(),
    offsetMs: 0,
    doneLabel: 'Завершено',
  },
} satisfies Meta<typeof AuctionCountdown>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Running: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('timer'),
    ).not.toHaveTextContent('Завершено');
  },
};

export const LastMinute: Story = {
  args: { target: new Date(Date.now() + 45_000).toISOString() },
};

export const Ended: Story = {
  args: { target: new Date(Date.now() - HOUR).toISOString() },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('timer')).toHaveTextContent(
      'Завершено',
    );
  },
};
