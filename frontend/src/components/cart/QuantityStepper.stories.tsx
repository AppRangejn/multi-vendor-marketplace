import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { QuantityStepper } from './QuantityStepper';

function Controlled({
  initial,
  max,
  min,
}: {
  initial: number;
  max: number;
  min?: number;
}) {
  const [value, setValue] = useState(initial);
  return (
    <QuantityStepper
      value={value}
      min={min}
      max={max}
      label="Кількість"
      onChange={setValue}
    />
  );
}

const meta = {
  title: 'Cart/QuantityStepper',
  component: Controlled,
  args: { initial: 1, max: 3 },
} satisfies Meta<typeof Controlled>;

export default meta;
type Story = StoryObj<typeof meta>;

export const StopsAtStock: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const more = canvas.getByRole('button', { name: 'Збільшити кількість' });
    await expect(
      canvas.getByRole('button', { name: 'Зменшити кількість' }),
    ).toBeDisabled();
    await userEvent.click(more);
    await userEvent.click(more);
    await expect(canvas.getByText('3')).toBeInTheDocument();
    await expect(more).toBeDisabled();
  },
};

export const AllowsZero: Story = {
  args: { initial: 1, min: 0, max: 2 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Зменшити кількість' }),
    );
    await expect(canvas.getByText('0')).toBeInTheDocument();
  },
};
