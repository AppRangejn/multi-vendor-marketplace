import { describe, expect, it } from 'vitest';
import { flattenCategories } from './categories';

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
