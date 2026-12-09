import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { dispute, sellerOrder } from '@/test/fixtures';
import { SellerOrderCard } from './SellerOrderCard';

const meta = {
  title: 'Orders/SellerOrderCard',
  component: SellerOrderCard,
  args: { sellerOrder: sellerOrder(), disputes: [], now: Date.now() },
  decorators: [(Story) => <div style={{ width: 640 }}>{Story()}</div>],
} satisfies Meta<typeof SellerOrderCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Completed: Story = {
  play: async ({ canvasElement }) => {
    const region = within(
      within(canvasElement).getByRole('region', { name: 'Світло' }),
    );
    await expect(
      region.getByRole('button', { name: 'Залишити відгук' }),
    ).toBeInTheDocument();
    await expect(
      region.getByRole('button', { name: 'Відкрити спір' }),
    ).toBeInTheDocument();
  },
};

export const Processing: Story = {
  args: {
    sellerOrder: sellerOrder({
      status: 'PROCESSING',
      shippedAt: null,
      completedAt: null,
    }),
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).queryByRole('button', { name: 'Відкрити спір' }),
    ).toBeNull();
  },
};

export const Cancelled: Story = {
  args: {
    sellerOrder: sellerOrder({
      status: 'CANCELLED',
      shippedAt: null,
      completedAt: null,
      cancelledAt: new Date().toISOString(),
      cancelReason: 'Товару немає на складі',
    }),
  },
};

export const WithOpenDispute: Story = {
  args: { disputes: [dispute()] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(/Спір від/),
    ).toBeInTheDocument();
  },
};
