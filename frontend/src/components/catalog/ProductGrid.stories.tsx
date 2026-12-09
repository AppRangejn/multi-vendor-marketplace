import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { product } from '@/test/fixtures';
import { ProductGrid } from './ProductGrid';

const products = [
  product(),
  product({ id: 'p2', title: 'Крісло', price: 899000, stock: 2 }),
  product({
    id: 'p3',
    title: 'Килим',
    price: 129900,
    stock: 0,
    inStock: false,
  }),
  product({ id: 'p4', title: 'Ваза', price: 45000 }),
];

const meta = {
  title: 'Catalog/ProductGrid',
  component: ProductGrid,
  args: { products },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ProductGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole('link')).toHaveLength(
      products.length,
    );
  },
};

export const Loading: Story = { args: { products: [], loading: true } };
