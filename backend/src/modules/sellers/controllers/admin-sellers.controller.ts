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
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  RejectSellerDto,
  SellerApplicationsQueryDto,
} from '../dto/seller-application.dto.js';
import {
  AdminSellerApplicationListDto,
  SellerApplicationDto,
} from '../dto/seller-response.dto.js';
import { SellersService } from '../services/sellers.service.js';

@ApiTags('admin / sellers')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.ADMIN)
@Controller('admin/sellers')
export class AdminSellersController {
  constructor(private readonly sellers: SellersService) {}

  @Get('applications')
  @ApiOkResponse({ type: AdminSellerApplicationListDto })
  list(
    @Query() query: SellerApplicationsQueryDto,
  ): Promise<AdminSellerApplicationListDto> {
    return this.sellers.list(query);
  }

  @Post('applications/:userId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerApplicationDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  approve(
    @CurrentUser() admin: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<SellerApplicationDto> {
    return this.sellers.approve(admin.id, userId);
  }

  @Post('applications/:userId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerApplicationDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  reject(
    @CurrentUser() admin: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: RejectSellerDto,
  ): Promise<SellerApplicationDto> {
    return this.sellers.reject(admin.id, userId, dto);
  }
}
