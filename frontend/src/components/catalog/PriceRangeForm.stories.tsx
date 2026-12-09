import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { PriceRangeForm } from './PriceRangeForm';

const meta = {
  title: 'Catalog/PriceRangeForm',
  component: PriceRangeForm,
  args: { onApply: fn() },
  decorators: [(Story) => <div style={{ width: 260 }}>{Story()}</div>],
} satisfies Meta<typeof PriceRangeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AppliesInKopiykas: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(/Від/), '100');
    await userEvent.type(canvas.getByLabelText(/До/), '250.50');
    await userEvent.click(canvas.getByRole('button'));
    await expect(args.onApply).toHaveBeenCalledWith({
      minPrice: 10000,
      maxPrice: 25050,
    });
  },
};

export const InvalidRange: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(/Від/), '500');
    await userEvent.type(canvas.getByLabelText(/До/), '100');
    await userEvent.click(canvas.getByRole('button'));
    await expect(
      await canvas.findByText('Мінімальна ціна більша за максимальну'),
    ).toBeInTheDocument();
    await expect(args.onApply).not.toHaveBeenCalled();
  },
};
