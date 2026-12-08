import { Injectable } from '@nestjs/common';
import {
  AGGREGATE,
  CACHE_KEY,
  CACHE_TTL_SECONDS,
  CATEGORY_ACTION,
  CATEGORY_LIMITS,
  type CategoryAction,
  DOMAIN_EVENT,
  ERROR_CODE,
} from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
  EntityNotFoundException,
} from '#common/exceptions/app.exception.js';
import { slugify } from '#common/utils/slugify.js';
import { Prisma, type Category } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { PrismaTransactionClient } from '#infrastructure/database/prisma.types.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type {
  CreateCategoryDto,
  UpdateCategoryDto,
} from '../dto/category-input.dto.js';
import {
  type CategoryDetailsDto,
  CategoryResponseDto,
  type CategoryTreeNodeDto,
} from '../dto/category-response.dto.js';
import { CategoriesRepository } from '../repositories/categories.repository.js';
import { CategoryTree } from './category-tree.js';

const FALLBACK_SLUG = 'category';

const isForeignKeyViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  (error.code === 'P2003' || error.code === 'P2014');

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesRepository,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
  ) {}

  tree(): Promise<CategoryTreeNodeDto[]> {
    return this.cache.getOrLoad(
      'categories',
      CACHE_KEY.categories,
      CACHE_TTL_SECONDS.CATEGORIES,
      async () => new CategoryTree(await this.categories.findAll()).toNodes(),
    );
  }

  async details(slug: string): Promise<CategoryDetailsDto> {
    const category = await this.categories.findBySlug(slug);
    if (!category) throw new EntityNotFoundException('Category');
    const tree = new CategoryTree(await this.categories.findAll());
    return Object.assign(CategoryResponseDto.from(category), {
      path: tree.path(category.id).map((c) => CategoryResponseDto.from(c)),
      children: tree
        .children(category.id)
        .map((c) => CategoryResponseDto.from(c)),
    });
  }

  create(dto: CreateCategoryDto): Promise<CategoryResponseDto> {
    return this.mutateTree(async (tree, tx) => {
      const parentId = dto.parentId ?? null;
      if (parentId) this.assertFits(tree, parentId, 1);

      const category = await this.categories.create(
        {
          name: dto.name,
          slug: this.resolveSlug(tree, dto.name, dto.slug),
          parentId,
        },
        tx,
      );
      await this.publish(tx, category, CATEGORY_ACTION.CREATED);
      return CategoryResponseDto.from(category);
    });
  }

  update(id: string, dto: UpdateCategoryDto): Promise<CategoryResponseDto> {
    return this.mutateTree(async (tree, tx) => {
      const current = this.require(tree, id);
      const parentId =
        dto.parentId === undefined ? current.parentId : dto.parentId;

      if (parentId && parentId !== current.parentId) {
        if (tree.isDescendantOrSelf(parentId, id)) {
          throw new BusinessRuleException(
            ERROR_CODE.CATEGORY_CYCLE,
            'A category cannot be moved under itself or its descendants',
          );
        }
        this.assertFits(tree, parentId, tree.subtreeHeight(id));
      }

      const slug =
        dto.slug !== undefined
          ? this.resolveSlug(tree, dto.name ?? current.name, dto.slug, id)
          : current.slug;

      const category = await this.categories.update(
        id,
        { name: dto.name ?? current.name, slug, parentId },
        tx,
      );
      await this.publish(tx, category, CATEGORY_ACTION.UPDATED, {
        previousParentId: current.parentId,
        slugChanged: slug !== current.slug,
      });
      return CategoryResponseDto.from(category);
    });
  }

  remove(id: string): Promise<void> {
    return this.mutateTree(async (tree, tx) => {
      const category = this.require(tree, id);
      if (tree.children(id).length > 0) {
        throw new ConflictStateException(
          ERROR_CODE.CATEGORY_HAS_CHILDREN,
          'Move or delete the subcategories first',
        );
      }
      if ((await this.categories.countProducts(id, tx)) > 0) {
        throw this.hasProducts();
      }
      await this.categories.delete(id, tx);
      await this.publish(tx, category, CATEGORY_ACTION.DELETED);
    }).catch((error: unknown) => {
      if (isForeignKeyViolation(error)) throw this.hasProducts();
      throw error;
    });
  }

  private async mutateTree<T>(
    work: (tree: CategoryTree, tx: PrismaTransactionClient) => Promise<T>,
  ): Promise<T> {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.categories.lockTree(tx);
      return work(new CategoryTree(await this.categories.findAll(tx)), tx);
    });
    await this.cache.invalidateCategories();
    return result;
  }

  private require(tree: CategoryTree, id: string): Category {
    const category = tree.get(id);
    if (!category) throw new EntityNotFoundException('Category');
    return category;
  }

  private assertFits(
    tree: CategoryTree,
    parentId: string,
    height: number,
  ): void {
    if (!tree.get(parentId))
      throw new EntityNotFoundException('Parent category');
    if (tree.depth(parentId) + height > CATEGORY_LIMITS.MAX_DEPTH) {
      throw new BusinessRuleException(
        ERROR_CODE.CATEGORY_TOO_DEEP,
        `Categories can be nested at most ${CATEGORY_LIMITS.MAX_DEPTH} levels deep`,
        { maxDepth: CATEGORY_LIMITS.MAX_DEPTH },
      );
    }
  }

  private resolveSlug(
    tree: CategoryTree,
    name: string,
    explicit: string | undefined,
    exceptId?: string,
  ): string {
    const taken = tree.slugs(exceptId);
    if (explicit) {
      if (taken.has(explicit)) {
        throw new ConflictStateException(
          ERROR_CODE.CATEGORY_SLUG_TAKEN,
          `Slug "${explicit}" is already used`,
        );
      }
      return explicit;
    }

    const base =
      slugify(name, CATEGORY_LIMITS.SLUG_MAX_LENGTH) || FALLBACK_SLUG;
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      const suffix = `-${n}`;
      const candidate = `${base.slice(0, CATEGORY_LIMITS.SLUG_MAX_LENGTH - suffix.length)}${suffix}`;
      if (!taken.has(candidate)) return candidate;
    }
  }

  private publish(
    tx: PrismaTransactionClient,
    category: Category,
    action: CategoryAction,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    return this.outbox.append(tx, {
      type: DOMAIN_EVENT.CATEGORY_CHANGED,
      aggregateType: AGGREGATE.CATEGORY,
      aggregateId: category.id,
      payload: {
        action,
        categoryId: category.id,
        slug: category.slug,
        parentId: category.parentId,
        ...extra,
      },
    });
  }

  private hasProducts(): ConflictStateException {
    return new ConflictStateException(
      ERROR_CODE.CATEGORY_HAS_PRODUCTS,
      'Category still has products',
    );
  }
}
