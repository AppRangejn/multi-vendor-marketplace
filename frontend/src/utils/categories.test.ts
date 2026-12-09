import { describe, expect, it } from 'vitest';
import { descendantIds, flattenCategories } from './categories';

describe('flattenCategories', () => {
  it('lists every category depth-first with its depth', () => {
    const node = (id: string, children = [] as never[]) => ({
      id,
      name: id,
      slug: id,
      parentId: null,
      children,
    });
    const tree = [
      { ...node('home'), children: [node('lamps'), node('chairs')] },
      node('garden'),
    ];
    expect(flattenCategories(tree)).toEqual([
      { id: 'home', name: 'home', depth: 0 },
      { id: 'lamps', name: 'lamps', depth: 1 },
      { id: 'chairs', name: 'chairs', depth: 1 },
      { id: 'garden', name: 'garden', depth: 0 },
    ]);
  });
});

describe('descendantIds', () => {
  it('collects the node and everything below it', () => {
    const leaf = { id: 'c', name: 'c', slug: 'c', parentId: 'b', children: [] };
    const middle = {
      id: 'b',
      name: 'b',
      slug: 'b',
      parentId: 'a',
      children: [leaf],
    };
    const root = {
      id: 'a',
      name: 'a',
      slug: 'a',
      parentId: null,
      children: [middle],
    };
    expect([...descendantIds(root)]).toEqual(['a', 'b', 'c']);
    expect([...descendantIds(leaf)]).toEqual(['c']);
  });
});
