import { setTimeout as delay } from 'node:timers/promises';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DI_TOKEN,
  ERROR_CODE,
  LOCK_KEY,
  SEARCH_LIMITS,
} from '#common/constants/index.js';
import { ConflictStateException } from '#common/exceptions/app.exception.js';
import { CacheService } from '#infrastructure/cache/cache.service.js';
import {
  LockUnavailableError,
  RedisLockService,
} from '#infrastructure/redis/redis-lock.service.js';
import type { SearchEngine } from '#infrastructure/search/search-engine.port.js';
import { CategoriesRepository } from '#modules/categories/repositories/categories.repository.js';
import { CategoryTree } from '#modules/categories/services/category-tree.js';
import { ProductsRepository } from '#modules/products/repositories/products.repository.js';
import {
  ABSENT_FINGERPRINT,
  isIndexable,
  searchFingerprint,
  toSearchDocument,
} from './product-document.js';

const SYNC_CHUNK = 100;
const LOCK_RETRIES = 5;
const LOCK_RETRY_DELAY_MS = 200;
const REINDEX_LOCK_TTL_MS = 10 * 60_000;

interface SyncProgress {
  changed: boolean;
}

@Injectable()
export class SearchIndexerService {
  private readonly logger = new Logger(SearchIndexerService.name);

  constructor(
    @Inject(DI_TOKEN.SEARCH_ENGINE) private readonly search: SearchEngine,
    private readonly products: ProductsRepository,
    private readonly categories: CategoriesRepository,
    private readonly locks: RedisLockService,
    private readonly cache: CacheService,
  ) {}

  async syncProducts(ids: readonly string[]): Promise<void> {
    const progress: SyncProgress = { changed: false };
    try {
      await this.syncChunks(ids, progress);
    } finally {
      if (progress.changed) await this.cache.bumpCatalogGeneration();
    }
  }

  async syncCategorySubtree(categoryId: string): Promise<void> {
    const tree = new CategoryTree(await this.categories.findAll());
    const subtree = tree.subtreeIds(categoryId);
    if (subtree.length === 0) return;
    await this.syncProducts(
      await this.products.findLiveIdsInCategories(subtree),
    );
  }

  async reindexAll(): Promise<number> {
    try {
      return await this.locks.withLocks(
        [LOCK_KEY.searchReindex],
        REINDEX_LOCK_TTL_MS,
        () => this.rebuild(),
      );
    } catch (error) {
      if (error instanceof LockUnavailableError) {
        throw new ConflictStateException(
          ERROR_CODE.REINDEX_IN_PROGRESS,
          'A full reindex is already running',
        );
      }
      throw error;
    }
  }

  async reindexIfEmpty(): Promise<void> {
    await this.search.ensureProductIndex();
    if ((await this.search.countProducts()) > 0) return;
    const indexed = await this.reindexAll();
    this.logger.log(`Search index was empty, indexed ${indexed} products`);
  }

  private async rebuild(): Promise<number> {
    const startedAt = new Date();
    const tree = new CategoryTree(await this.categories.findAll());
    let indexed = 0;

    await this.search.rebuildProducts(async (writer) => {
      let afterId: string | null = null;
      for (;;) {
        const batch = await this.products.findLiveBatch(
          afterId,
          SEARCH_LIMITS.REINDEX_BATCH_SIZE,
        );
        if (batch.length === 0) break;
        const documents = batch.map((product) =>
          toSearchDocument(product, tree),
        );
        await writer.upsert(documents);
        await this.cache.storeSearchFingerprints(
          Object.fromEntries(
            documents.map((document) => [
              document.id,
              searchFingerprint(document),
            ]),
          ),
        );
        indexed += batch.length;
        afterId = batch[batch.length - 1].id;
      }
    });

    try {
      await this.syncChunks(
        await this.products.findIdsChangedSince(startedAt),
        { changed: false },
      );
    } finally {
      await this.cache.bumpCatalogGeneration();
    }
    return indexed;
  }

  private async syncChunks(
    ids: readonly string[],
    progress: SyncProgress,
  ): Promise<void> {
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += SYNC_CHUNK) {
      if (await this.syncChunk(unique.slice(i, i + SYNC_CHUNK))) {
        progress.changed = true;
      }
    }
  }

  private async syncChunk(ids: string[]): Promise<boolean> {
    for (let attempt = 1; ; attempt++) {
      try {
        const changed = await this.locks.withLocks(
          ids.map((id) => LOCK_KEY.searchProduct(id)),
          SEARCH_LIMITS.INDEX_LOCK_TTL_MS,
          () => this.writeChunk(ids),
        );
        await this.cache.invalidateProducts(ids);
        return changed;
      } catch (error) {
        if (
          !(error instanceof LockUnavailableError) ||
          attempt >= LOCK_RETRIES
        ) {
          throw error;
        }
        await delay(LOCK_RETRY_DELAY_MS * attempt);
      }
    }
  }

  private async writeChunk(ids: string[]): Promise<boolean> {
    const [rows, categories, previous] = await Promise.all([
      this.products.findManyByIds(ids),
      this.categories.findAll(),
      this.cache.searchFingerprints(ids),
    ]);
    const tree = new CategoryTree(categories);
    const documents = rows
      .filter(isIndexable)
      .map((product) => toSearchDocument(product, tree));
    const fingerprints: Record<string, string> = Object.fromEntries(
      ids.map((id) => [id, ABSENT_FINGERPRINT]),
    );
    for (const document of documents) {
      fingerprints[document.id] = searchFingerprint(document);
    }

    await this.search.upsertProducts(documents);
    await this.search.deleteProducts(
      ids.filter((id) => fingerprints[id] === ABSENT_FINGERPRINT),
    );
    await this.cache.storeSearchFingerprints(fingerprints);
    return (
      previous === undefined ||
      ids.some((id, index) => previous[index] !== fingerprints[id])
    );
  }
}
