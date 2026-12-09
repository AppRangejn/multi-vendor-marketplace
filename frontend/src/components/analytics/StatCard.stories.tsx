import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { formatMoney } from '@/utils/money';
import { ChangeBadge } from './ChangeBadge';
import { StatCard, StatGrid } from './StatCard';

const meta = {
  title: 'Analytics/StatCard',
  component: StatCard,
  args: {
    label: 'Виручка платформи',
    value: formatMoney(1250000),
    hint: 'Сума комісій',
  },
} satisfies Meta<typeof StatCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Сума комісій'),
    ).toBeInTheDocument();
  },
};

export const Grid: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <StatGrid>
      <StatCard
        label="Виручка платформи"
        value={formatMoney(1250000)}
        hint={<ChangeBadge percent={12.4} />}
      />
      <StatCard
        label="Продажі"
        value={formatMoney(12500000)}
        hint={<ChangeBadge percent={-3.2} />}
      />
      <StatCard
        label="Конверсія кошик → замовлення"
        value="34,5%"
        hint="69 оплачених з 200 кошиків"
      />
      <StatCard
        label="Замовлень"
        value={128}
        hint={<ChangeBadge percent={null} />}
      />
    </StatGrid>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('+12.4% до попередніх 30 днів'),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('-3.2% до попередніх 30 днів'),
    ).toBeInTheDocument();
  },
};
