import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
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
  OpenDisputeDto,
} from '../dto/dispute.dto.js';
import { DisputesService } from '../services/disputes.service.js';

@ApiTags('disputes')
@ApiBearerAuth()
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.CUSTOMER)
@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Post()
  @ApiCreatedResponse({ type: DisputeDto })
  @ApiConflictResponse({
    type: ApiErrorResponseDto,
    description: 'DISPUTE_ALREADY_OPEN',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponseDto,
    description: 'DISPUTE_NOT_ALLOWED: wrong status, window closed or paid out',
  })
  open(
    @CurrentUser() user: AuthUser,
    @Body() dto: OpenDisputeDto,
  ): Promise<DisputeDto> {
    return this.disputes.open(user.id, dto);
  }

  @Get()
  @ApiOkResponse({ type: DisputeListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: DisputeListQueryDto,
  ): Promise<DisputeListDto> {
    return this.disputes.listForCustomer(user.id, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: DisputeDto })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DisputeDto> {
    return this.disputes.getForCustomer(user.id, id);
  }
}
