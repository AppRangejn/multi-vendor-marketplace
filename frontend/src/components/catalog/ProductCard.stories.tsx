import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { product } from '@/test/fixtures';
import { ProductCard } from './ProductCard';

const meta = {
  title: 'Catalog/ProductCard',
  component: ProductCard,
  args: { product: product() },
  decorators: [(Story) => <div style={{ width: 260 }}>{Story()}</div>],
} satisfies Meta<typeof ProductCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FixedPrice: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: /Лампа/ })).toHaveAttribute(
      'href',
      `/products/${product().id}`,
    );
    await expect(canvas.getByText(/2\s500\s₴/)).toBeInTheDocument();
  },
};

export const LowStock: Story = { args: { product: product({ stock: 3 }) } };

export const OutOfStock: Story = {
  args: { product: product({ stock: 0, inStock: false }) },
};

export const Auction: Story = {
  args: {
    product: product({
      type: 'AUCTION',
      title: 'Вінтажний годинник',
      price: null,
      stock: 1,
      auction: {
        startPrice: 100000,
        bidStep: 5000,
        currentPrice: 120000,
        minNextBid: 125000,
        bidsCount: 3,
        startsAt: '2026-12-01T00:00:00.000Z',
        endsAt: '2026-12-31T00:00:00.000Z',
        status: 'ACTIVE',
      },
    }),
  },
};

export const WithoutReviews: Story = {
  args: { product: product({ rating: { average: 0, count: 0 } }) },
};
