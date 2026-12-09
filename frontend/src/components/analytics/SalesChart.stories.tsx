import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { salesChart } from '@/stories/sales';
import { SalesChart } from './SalesChart';

const data = salesChart();

const meta = {
  title: 'Analytics/SalesChart',
  component: SalesChart,
  args: { data, title: 'Продажі за 30 днів' },
  decorators: [(Story) => <div style={{ width: 760 }}>{Story()}</div>],
} satisfies Meta<typeof SalesChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const VersusPreviousPeriod: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('heading', { name: 'Продажі за 30 днів' }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText(new RegExp(`\\+${data.change.netAmount}%`)),
    ).toBeInTheDocument();
  },
};

export const NoPreviousData: Story = {
  args: {
    data: {
      ...data,
      change: { netAmount: null, ordersCount: null, commissionAmount: null },
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('немає даних за попередній період'),
    ).toBeInTheDocument();
  },
};
