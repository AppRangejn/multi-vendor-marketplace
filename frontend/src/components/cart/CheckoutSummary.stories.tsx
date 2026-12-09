import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { cart } from '@/test/fixtures';
import { CheckoutSummary } from './CheckoutSummary';

const meta = {
  title: 'Cart/CheckoutSummary',
  component: CheckoutSummary,
  args: { cart: cart(), busy: false },
  decorators: [(Story) => <div style={{ width: 340 }}>{Story()}</div>],
} satisfies Meta<typeof CheckoutSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SplitBetweenSellers: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/^90\s₴$/)).toBeInTheDocument();
    await expect(canvas.getByText('Продавців').nextSibling).toHaveTextContent(
      '2',
    );
  },
};

export const Updating: Story = { args: { busy: true } };

export const NotReady: Story = {
  args: { cart: cart({ checkoutReady: false }) },
};
