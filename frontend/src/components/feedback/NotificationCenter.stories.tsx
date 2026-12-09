import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { NOTIFICATION_KIND, WS_SERVER_EVENT } from '@/constants/realtime';
import { fakeRealtime } from '@/test/fake-realtime';
import { NotificationCenter } from './NotificationCenter';

const realtime = fakeRealtime();

const meta = {
  title: 'Feedback/NotificationCenter',
  component: NotificationCenter,
  parameters: {
    layout: 'fullscreen',
    environment: { realtime: realtime.client },
  },
} satisfies Meta<typeof NotificationCenter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Outbid: Story = {
  play: async ({ canvasElement }) => {
    realtime.emit(WS_SERVER_EVENT.NOTIFICATION, {
      id: `n-${Date.now()}`,
      type: 'notification',
      version: 1,
      occurredAt: new Date().toISOString(),
      data: {
        kind: NOTIFICATION_KIND.AUCTION_OUTBID,
        productId: '44444444-4444-4444-8444-444444444444',
      },
    });
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByText('Вашу ставку перебили.'),
    ).toBeInTheDocument();
    await expect(
      body.getByRole('link', { name: 'До лота' }),
    ).toBeInTheDocument();
  },
};
