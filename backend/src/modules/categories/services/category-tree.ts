import type { Category } from '#generated/prisma/client.js';
import {
  CategoryResponseDto,
  type CategoryTreeNodeDto,
} from '../dto/category-response.dto.js';

export class CategoryTree {
  private readonly byId: Map<string, Category>;
  private readonly childrenOf = new Map<string | null, Category[]>();

  constructor(categories: readonly Category[]) {
    this.byId = new Map(categories.map((category) => [category.id, category]));
    for (const category of categories) {
      const siblings = this.childrenOf.get(category.parentId) ?? [];
      siblings.push(category);
      this.childrenOf.set(category.parentId, siblings);
    }
  }

  get(id: string): Category | undefined {
    return this.byId.get(id);
  }

  children(id: string | null): Category[] {
    return this.childrenOf.get(id) ?? [];
  }

  slugs(exceptId?: string): Set<string> {
    return new Set(
      [...this.byId.values()]
        .filter((category) => category.id !== exceptId)
        .map((category) => category.slug),
    );
  }

  path(id: string): Category[] {
    const path: Category[] = [];
    let current = this.byId.get(id);
    while (current) {
      path.unshift(current);
      current = current.parentId ? this.byId.get(current.parentId) : undefined;
    }
    return path;
  }

  depth(id: string): number {
    return this.path(id).length;
  }

  isDescendantOrSelf(candidateId: string, ancestorId: string): boolean {
    return this.path(candidateId).some(
      (category) => category.id === ancestorId,
    );
  }

  subtreeHeight(id: string): number {
    const children = this.children(id);
    return (
      1 + Math.max(0, ...children.map((child) => this.subtreeHeight(child.id)))
    );
  }

  subtreeIds(rootId: string): string[] {
    if (!this.byId.has(rootId)) return [];
    const ids: string[] = [];
    const stack = [rootId];
    while (stack.length > 0) {
      const id = stack.pop()!;
      ids.push(id);
      stack.push(...this.children(id).map((child) => child.id));
    }
    return ids;
  }

  toNodes(parentId: string | null = null): CategoryTreeNodeDto[] {
    return this.children(parentId).map((category) =>
      Object.assign(CategoryResponseDto.from(category), {
        children: this.toNodes(category.id),
      }),
    );
  }
}
