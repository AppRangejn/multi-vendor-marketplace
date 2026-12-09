import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { QueryError } from './QueryError';

const meta = {
  title: 'Feedback/QueryError',
  component: QueryError,
  args: {
    error: { status: 'FETCH_ERROR', error: 'Failed to fetch' },
    onRetry: fn(),
  },
} satisfies Meta<typeof QueryError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NetworkError: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('Немає з’єднання з сервером. Перевірте мережу.'),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Повторити' }));
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

export const ApiError: Story = {
  args: {
    error: {
      status: 404,
      data: {
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Product not found',
      },
    },
    onRetry: undefined,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Не знайдено.')).toBeInTheDocument();
    await expect(canvas.queryByRole('button')).toBeNull();
  },
};
