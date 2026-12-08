import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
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
} from '../dto/dispute.dto.js';
import { DisputesService } from '../services/disputes.service.js';

@ApiTags('seller / disputes')
@ApiBearerAuth()
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.SELLER)
@Controller('seller/disputes')
export class SellerDisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get()
  @ApiOkResponse({ type: DisputeListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: DisputeListQueryDto,
  ): Promise<DisputeListDto> {
    return this.disputes.listForSeller(user.id, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: DisputeDto })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DisputeDto> {
    return this.disputes.getForSeller(user.id, id);
  }
}
