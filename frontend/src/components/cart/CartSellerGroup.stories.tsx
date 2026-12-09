import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { cart } from '@/test/fixtures';
import { CartSellerGroup } from './CartSellerGroup';

const groups = cart().sellers;

const meta = {
  title: 'Cart/CartSellerGroup',
  component: CartSellerGroup,
  args: { group: groups[0] },
  decorators: [(Story) => <div style={{ width: 640 }}>{Story()}</div>],
} satisfies Meta<typeof CartSellerGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Світло')).toBeInTheDocument();
    await expect(canvas.getByText('Лампа')).toBeInTheDocument();
  },
};

export const StockProblem: Story = {
  args: {
    group: {
      ...groups[0],
      items: [
        {
          ...groups[0].items[0],
          quantity: 4,
          availableStock: 2,
          problem: 'INSUFFICIENT_STOCK',
        },
      ],
    },
  },
};

export const Unavailable: Story = {
  args: {
    group: {
      ...groups[1],
      items: [
        { ...groups[1].items[0], availableStock: 0, problem: 'UNAVAILABLE' },
      ],
    },
  },
};
