import Stack from '@mui/material/Stack';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import {
  DISPUTE_STATUS_COLOR,
  DISPUTE_STATUS_LABEL,
  ORDER_STATUS_COLOR,
  ORDER_STATUS_LABEL,
  SELLER_ORDER_STATUS_COLOR,
  SELLER_ORDER_STATUS_LABEL,
} from '@/constants/orders';
import { PRODUCT_STATUS_COLOR, PRODUCT_STATUS_LABEL } from '@/constants/seller';
import { StatusChip } from './StatusChip';

function Palette<T extends string>({
  labels,
  colors,
}: {
  labels: Readonly<Record<T, string>>;
  colors: Parameters<typeof StatusChip<T>>[0]['colors'];
}) {
  return (
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
      {(Object.keys(labels) as T[]).map((status) => (
        <StatusChip
          key={status}
          status={status}
          labels={labels}
          colors={colors}
        />
      ))}
    </Stack>
  );
}

const meta = {
  title: 'Orders/StatusChip',
  component: StatusChip,
  args: {
    status: 'SHIPPED',
    labels: SELLER_ORDER_STATUS_LABEL,
    colors: SELLER_ORDER_STATUS_COLOR,
  },
} satisfies Meta<typeof StatusChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(SELLER_ORDER_STATUS_LABEL.SHIPPED),
    ).toBeInTheDocument();
  },
};

export const AllStatuses: Story = {
  render: () => (
    <Stack spacing={2}>
      <Palette labels={ORDER_STATUS_LABEL} colors={ORDER_STATUS_COLOR} />
      <Palette
        labels={SELLER_ORDER_STATUS_LABEL}
        colors={SELLER_ORDER_STATUS_COLOR}
      />
      <Palette labels={DISPUTE_STATUS_LABEL} colors={DISPUTE_STATUS_COLOR} />
      <Palette labels={PRODUCT_STATUS_LABEL} colors={PRODUCT_STATUS_COLOR} />
    </Stack>
  ),
};
