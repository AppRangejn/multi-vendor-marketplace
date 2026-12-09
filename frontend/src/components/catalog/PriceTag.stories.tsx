import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { PriceTag } from './PriceTag';

const meta = {
  title: 'Catalog/PriceTag',
  component: PriceTag,
  args: { amount: 250000, variant: 'h6' },
} satisfies Meta<typeof PriceTag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(/^2\s500\s₴$/),
    ).toBeInTheDocument();
  },
};

export const WithKopiykas: Story = { args: { amount: 12550 } };

export const NoPrice: Story = {
  args: { amount: null },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Ціну не вказано'),
    ).toBeInTheDocument();
  },
};
