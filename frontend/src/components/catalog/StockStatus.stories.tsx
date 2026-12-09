import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { StockStatus } from './StockStatus';

const meta = {
  title: 'Catalog/StockStatus',
  component: StockStatus,
  args: { state: { stock: 12, price: 250000, available: true } },
} satisfies Meta<typeof StockStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InStock: Story = {};

export const LowStock: Story = {
  args: { state: { stock: 2, price: 250000, available: true } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Залишилось 2 шт.'),
    ).toBeInTheDocument();
  },
};

export const OutOfStock: Story = {
  args: { state: { stock: 0, price: 250000, available: true } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Немає в наявності'),
    ).toBeInTheDocument();
  },
};

export const Unavailable: Story = {
  args: { state: { stock: 5, price: 250000, available: false } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Недоступний'),
    ).toBeInTheDocument();
  },
};
