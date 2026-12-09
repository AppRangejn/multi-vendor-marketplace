import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { CategoryNode } from '@/types/catalog';
import { CategoryTree } from './CategoryTree';

const node = (
  id: string,
  name: string,
  children: CategoryNode[] = [],
): CategoryNode => ({
  id,
  name,
  slug: id,
  parentId: null,
  children,
});

const tree = [
  node('home', 'Дім', [
    node('lamps', 'Освітлення'),
    node('textile', 'Текстиль'),
  ]),
  node('electronics', 'Електроніка', [node('audio', 'Аудіо')]),
];

const meta = {
  title: 'Catalog/CategoryTree',
  component: CategoryTree,
  args: {
    categories: tree,
    counts: { lamps: 12, textile: 4, audio: 7 },
    onSelect: fn(),
  },
  decorators: [(Story) => <div style={{ width: 260 }}>{Story()}</div>],
} satisfies Meta<typeof CategoryTree>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithCounts: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /Освітлення/ }));
    await expect(args.onSelect).toHaveBeenCalledWith('lamps');
  },
};

export const Selected: Story = {
  args: { selectedId: 'lamps' },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: /Освітлення/ }),
    );
    await expect(args.onSelect).toHaveBeenCalledWith(undefined);
  },
};
