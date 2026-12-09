import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { CONNECTION_STATUS, type ConnectionStatus } from '@/constants/realtime';
import { ConnectionStatusBanner } from './ConnectionStatusBanner';

const withStatus = (status: ConnectionStatus) => ({
  environment: { preloadedState: { realtime: { status } } },
});

const meta = {
  title: 'Feedback/ConnectionStatusBanner',
  component: ConnectionStatusBanner,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ConnectionStatusBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Reconnecting: Story = {
  parameters: withStatus(CONNECTION_STATUS.RECONNECTING),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('status')).toHaveTextContent(
      'З’єднання втрачено',
    );
  },
};

export const Connected: Story = {
  parameters: withStatus(CONNECTION_STATUS.CONNECTED),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('status')).toBeNull();
  },
};
