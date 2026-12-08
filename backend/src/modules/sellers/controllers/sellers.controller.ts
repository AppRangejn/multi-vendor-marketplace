import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Public } from '#common/decorators/public.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { ApplySellerDto } from '../dto/seller-application.dto.js';
import {
  PublicSellerDto,
  SellerApplicationDto,
} from '../dto/seller-response.dto.js';
import { SellersService } from '../services/sellers.service.js';

@ApiTags('sellers')
@Controller('sellers')
export class SellersController {
  constructor(private readonly sellers: SellersService) {}

  @Post('application')
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: SellerApplicationDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  apply(
    @CurrentUser() user: AuthUser,
    @Body() dto: ApplySellerDto,
  ): Promise<SellerApplicationDto> {
    return this.sellers.apply(user.id, dto);
  }

  @Get('application')
  @ApiBearerAuth()
  @ApiOkResponse({ type: SellerApplicationDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  myApplication(@CurrentUser() user: AuthUser): Promise<SellerApplicationDto> {
    return this.sellers.myApplication(user.id);
  }

  @Get(':sellerId')
  @Public()
  @ApiOkResponse({ type: PublicSellerDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  publicProfile(
    @Param('sellerId', ParseUUIDPipe) sellerId: string,
  ): Promise<PublicSellerDto> {
    return this.sellers.publicProfile(sellerId);
  }
}
