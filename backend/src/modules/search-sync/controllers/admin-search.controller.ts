import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { SearchIndexerService } from '../services/search-indexer.service.js';

class ReindexResultDto {
  @ApiProperty() indexed: number;
}

@ApiTags('admin / search')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.ADMIN)
@Controller('admin/search')
export class AdminSearchController {
  constructor(private readonly indexer: SearchIndexerService) {}

  @Post('reindex')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ReindexResultDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  async reindex(): Promise<ReindexResultDto> {
    return { indexed: await this.indexer.reindexAll() };
  }
}
