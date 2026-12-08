import type { Category } from '#generated/prisma/client.js';
import { CategoryTree } from './category-tree.js';

const category = (id: string, parentId: string | null): Category => ({
  id,
  name: id,
  slug: id,
  parentId,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const tree = new CategoryTree([
  category('electronics', null),
  category('phones', 'electronics'),
  category('android', 'phones'),
  category('laptops', 'electronics'),
  category('books', null),
]);

describe('CategoryTree', () => {
  it('builds the path from the root', () => {
    expect(tree.path('android').map((c) => c.id)).toEqual([
      'electronics',
      'phones',
      'android',
    ]);
    expect(tree.depth('android')).toBe(3);
    expect(tree.depth('books')).toBe(1);
  });

  it('detects descendants for cycle protection', () => {
    expect(tree.isDescendantOrSelf('android', 'electronics')).toBe(true);
    expect(tree.isDescendantOrSelf('phones', 'phones')).toBe(true);
    expect(tree.isDescendantOrSelf('books', 'electronics')).toBe(false);
  });

  it('measures subtree height', () => {
    expect(tree.subtreeHeight('electronics')).toBe(3);
    expect(tree.subtreeHeight('laptops')).toBe(1);
  });

  it('renders nested nodes', () => {
    const nodes = tree.toNodes();
    expect(nodes.map((n) => n.id)).toEqual(['electronics', 'books']);
    expect(nodes[0].children.map((n) => n.id)).toEqual(['phones', 'laptops']);
    expect(nodes[0].children[0].children[0]).toMatchObject({
      id: 'android',
      parentId: 'phones',
      children: [],
    });
  });

  it('lists taken slugs except the edited category', () => {
    expect(tree.slugs('books').has('books')).toBe(false);
    expect(tree.slugs().has('books')).toBe(true);
  });

  it('collects a subtree including the root', () => {
    expect(tree.subtreeIds('electronics').sort()).toEqual(
      ['android', 'electronics', 'laptops', 'phones'].sort(),
    );
    expect(tree.subtreeIds('missing')).toEqual([]);
  });
});
