import { Global, Module } from '@nestjs/common';
import { DI_TOKEN } from '#common/constants/index.js';
import { MeilisearchAdapter } from './meilisearch.adapter.js';

@Global()
@Module({
  providers: [
    { provide: DI_TOKEN.SEARCH_ENGINE, useClass: MeilisearchAdapter },
  ],
  exports: [DI_TOKEN.SEARCH_ENGINE],
})
export class SearchModule {}
