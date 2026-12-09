import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { dispute } from '@/test/fixtures';
import { DisputeCard } from './DisputeCard';

const meta = {
  title: 'Orders/DisputeCard',
  component: DisputeCard,
  args: {
    dispute: dispute(),
    link: { to: '/admin/disputes/d-1', label: 'Розглянути' },
  },
  decorators: [(Story) => <div style={{ width: 560 }}>{Story()}</div>],
} satisfies Meta<typeof DisputeCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('link', { name: 'Розглянути' }),
    ).toHaveAttribute('href', '/admin/disputes/d-1');
  },
};

export const PartiallyRefunded: Story = {
  args: {
    dispute: dispute({
      status: 'RESOLVED',
      resolution: 'PARTIAL_REFUND',
      refundAmount: 2500,
      resolutionNote: 'Одна лампа з браком',
    }),
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(/Одна лампа з браком/),
    ).toBeInTheDocument();
  },
};
