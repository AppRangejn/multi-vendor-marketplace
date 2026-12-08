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
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import {
  AuctionDto,
  RelistAuctionDto,
  SellerAuctionListDto,
  SellerAuctionQueryDto,
} from '../dto/auction.dto.js';
import { AuctionsService } from '../services/auctions.service.js';

@ApiTags('seller / auctions')
@ApiBearerAuth()
@Roles(ROLE.SELLER)
@Controller('seller/auctions')
export class SellerAuctionsController {
  constructor(private readonly auctions: AuctionsService) {}

  @Get()
  @ApiOkResponse({ type: SellerAuctionListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: SellerAuctionQueryDto,
  ): Promise<SellerAuctionListDto> {
    return this.auctions.listForSeller(user.id, query);
  }

  @Post(':productId/relist')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AuctionDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto })
  relist(
    @CurrentUser() user: AuthUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: RelistAuctionDto,
  ): Promise<AuctionDto> {
    return this.auctions.relist(user.id, productId, dto);
  }
}
