import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { ProductSales } from '@/types/seller';
import { formatMoney } from '@/utils/money';
import { RankingTable, type RankingColumn } from './RankingTable';

const rows: ProductSales[] = [
  {
    productId: 'p1',
    sellerId: 's1',
    title: 'Настільна лампа',
    unitsSold: 42,
    grossAmount: 10500000,
  },
  {
    productId: 'p2',
    sellerId: 's2',
    title: 'Крісло',
    unitsSold: 12,
    grossAmount: 10788000,
  },
  {
    productId: 'p3',
    sellerId: 's1',
    title: null,
    unitsSold: 5,
    grossAmount: 125000,
  },
];

const columns: RankingColumn<ProductSales>[] = [
  { label: 'Товар', render: (row) => row.title ?? 'Видалений товар' },
  { label: 'Продано, шт.', numeric: true, render: (row) => row.unitsSold },
  {
    label: 'Виручка',
    numeric: true,
    render: (row) => formatMoney(row.grossAmount),
  },
];

function ProductRanking(props: { rows: ProductSales[]; title: string }) {
  return (
    <RankingTable
      {...props}
      rowKey={(row) => row.productId}
      columns={columns}
      empty="Продажів за період немає."
    />
  );
}

const meta = {
  title: 'Admin/RankingTable',
  component: ProductRanking,
  args: { rows, title: 'Топ-5 товарів' },
  decorators: [(Story) => <div style={{ width: 560 }}>{Story()}</div>],
} satisfies Meta<typeof ProductRanking>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TopProducts: Story = {
  play: async ({ canvasElement }) => {
    const table = within(
      within(canvasElement).getByRole('table', { name: 'Топ-5 товарів' }),
    );
    await expect(table.getAllByRole('row')).toHaveLength(rows.length + 1);
    await expect(table.getByText('Видалений товар')).toBeInTheDocument();
  },
};

export const Empty: Story = {
  args: { rows: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Продажів за період немає.'),
    ).toBeInTheDocument();
  },
};
