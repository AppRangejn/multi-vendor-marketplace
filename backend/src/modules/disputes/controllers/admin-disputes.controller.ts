import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  DisputeDto,
  DisputeListDto,
  DisputeListQueryDto,
  ResolveDisputeDto,
} from '../dto/dispute.dto.js';
import { DisputesService } from '../services/disputes.service.js';

@ApiTags('admin / disputes')
@ApiBearerAuth()
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.ADMIN)
@Controller('admin/disputes')
export class AdminDisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get()
  @ApiOkResponse({ type: DisputeListDto })
  list(@Query() query: DisputeListQueryDto): Promise<DisputeListDto> {
    return this.disputes.listAll(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: DisputeDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<DisputeDto> {
    return this.disputes.getAny(id);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DisputeDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  startReview(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DisputeDto> {
    return this.disputes.startReview(admin.id, id);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DisputeDto })
  @ApiConflictResponse({
    type: ApiErrorResponseDto,
    description: 'Already resolved, or nothing left to refund',
  })
  resolve(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDisputeDto,
  ): Promise<DisputeDto> {
    return this.disputes.resolve(admin.id, id, dto);
  }
}
