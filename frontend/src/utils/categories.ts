import type { CategoryNode } from '@/types/catalog';

export interface FlatCategory {
  id: string;
  name: string;
  depth: number;
}

export function flattenCategories(
  nodes: readonly CategoryNode[],
  depth = 0,
): FlatCategory[] {
  return nodes.flatMap((node) => [
    { id: node.id, name: node.name, depth },
    ...flattenCategories(node.children, depth + 1),
  ]);
}

export function descendantIds(node: CategoryNode): Set<string> {
  const ids = new Set<string>([node.id]);
  for (const child of node.children) {
    for (const id of descendantIds(child)) ids.add(id);
  }
  return ids;
}
