import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { sellerOrderDetail } from '@/test/fixtures';
import { ResolveDisputeForm } from './ResolveDisputeForm';

const order = sellerOrderDetail({
  status: 'COMPLETED',
  items: [
    ...sellerOrderDetail().items,
    {
      id: 'item-2',
      productId: '66666666-6666-4666-8666-666666666666',
      title: 'Абажур',
      unitPrice: 1200,
      quantity: 1,
      refundedQuantity: 0,
      lineTotal: 1200,
      isAuctionWin: false,
    },
  ],
});

const meta = {
  title: 'Admin/ResolveDisputeForm',
  component: ResolveDisputeForm,
  args: { sellerOrder: order, onSubmit: fn(() => Promise.resolve()) },
  decorators: [(Story) => <div style={{ width: 520 }}>{Story()}</div>],
} satisfies Meta<typeof ResolveDisputeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullRefund: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/Покупцю буде повернено: 62\s₴/),
    ).toBeInTheDocument();
    await userEvent.type(
      canvas.getByLabelText('Коментар до рішення'),
      'Товар не відповідає опису',
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Винести рішення' }),
    );
    await waitFor(() =>
      expect(args.onSubmit).toHaveBeenCalledWith({
        resolution: 'FULL_REFUND',
        note: 'Товар не відповідає опису',
        restock: false,
      }),
    );
  },
};

export const PartialRefund: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('radio', { name: 'Часткове повернення' }),
    );
    await userEvent.type(
      canvas.getByLabelText('Коментар до рішення'),
      'Брак абажура',
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Винести рішення' }),
    );
    await expect(
      await canvas.findByText('Оберіть хоча б одну позицію'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(canvas.getByRole('group', { name: 'Абажур' })).getByRole(
        'button',
        { name: 'Збільшити кількість' },
      ),
    );
    await expect(
      canvas.getByText(/Покупцю буде повернено: 12\s₴/),
    ).toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Винести рішення' }),
    );
    await waitFor(() =>
      expect(args.onSubmit).toHaveBeenCalledWith({
        resolution: 'PARTIAL_REFUND',
        note: 'Брак абажура',
        restock: false,
        items: [{ itemId: 'item-2', quantity: 1 }],
      }),
    );
  },
};

export const Rejected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('radio', { name: 'Відхилено' }));
    await expect(
      canvas.queryByLabelText('Повернути товар на склад'),
    ).toBeNull();
    await expect(
      canvas.getByText(/Покупцю буде повернено: 0\s₴/),
    ).toBeInTheDocument();
  },
};
