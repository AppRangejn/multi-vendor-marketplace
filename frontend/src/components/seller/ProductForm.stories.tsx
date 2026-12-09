import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ProductForm, type ProductFormValues } from './ProductForm';

const empty: ProductFormValues = {
  type: 'FIXED_PRICE',
  categoryId: '',
  title: '',
  description: '',
  price: '',
  stock: '',
  startPrice: '',
  bidStep: '',
  startsAt: '',
  endsAt: '',
};

const categories = [
  { id: 'home', name: 'Дім', depth: 0 },
  { id: 'lamps', name: 'Освітлення', depth: 1 },
  { id: 'audio', name: 'Аудіо', depth: 0 },
];

const meta = {
  title: 'Seller/ProductForm',
  component: ProductForm,
  args: {
    initialValues: empty,
    categories,
    typeLocked: false,
    auctionLocked: false,
    canSubmitForModeration: true,
    onSubmit: fn(() => Promise.resolve()),
  },
  decorators: [(Story) => <div style={{ width: 640 }}>{Story()}</div>],
} satisfies Meta<typeof ProductForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewFixedPrice: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Зберегти' }));
    await waitFor(() =>
      expect(canvas.getByLabelText('Назва')).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const SwitchToAuction: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('radio', { name: 'Аукціон' }));
    await expect(canvas.getByLabelText('Стартова ціна, ₴')).toBeInTheDocument();
    await expect(canvas.getByLabelText('Завершення')).toBeInTheDocument();
    await expect(canvas.queryByLabelText('Ціна, ₴')).toBeNull();
  },
};

export const LiveAuctionTermsLocked: Story = {
  args: {
    initialValues: {
      ...empty,
      type: 'AUCTION',
      title: 'Годинник',
      categoryId: 'home',
      description: 'Вінтаж',
    },
    typeLocked: true,
    auctionLocked: true,
    canSubmitForModeration: false,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/Умови аукціону можна змінити лише/),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('radio', { name: 'Фіксована ціна' }),
    ).toBeDisabled();
    await expect(
      canvas.queryByRole('button', { name: /модерацію/ }),
    ).toBeNull();
  },
};
