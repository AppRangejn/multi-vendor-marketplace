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
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import {
  ProductStatusQueryDto,
  RejectProductDto,
} from '../dto/product-input.dto.js';
import {
  SellerProductDto,
  SellerProductListDto,
} from '../dto/product-response.dto.js';
import { ProductModerationService } from '../services/product-moderation.service.js';

@ApiTags('admin / products')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.ADMIN)
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly moderation: ProductModerationService) {}

  @Get()
  @ApiOkResponse({ type: SellerProductListDto })
  list(@Query() query: ProductStatusQueryDto): Promise<SellerProductListDto> {
    return this.moderation.list(query);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerProductDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  approve(@Param('id', ParseUUIDPipe) id: string): Promise<SellerProductDto> {
    return this.moderation.approve(id);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerProductDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectProductDto,
  ): Promise<SellerProductDto> {
    return this.moderation.reject(id, dto);
  }
}
