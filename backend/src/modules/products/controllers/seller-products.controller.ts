import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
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
  CreateProductDto,
  ProductStatusQueryDto,
  UpdateProductDto,
} from '../dto/product-input.dto.js';
import {
  SellerProductDto,
  SellerProductListDto,
} from '../dto/product-response.dto.js';
import { ProductsService } from '../services/products.service.js';

@ApiTags('seller / products')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorResponseDto })
@ApiNotFoundResponse({ type: ApiErrorResponseDto })
@Roles(ROLE.SELLER)
@Controller('seller/products')
export class SellerProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOkResponse({ type: SellerProductListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ProductStatusQueryDto,
  ): Promise<SellerProductListDto> {
    return this.products.list(user.id, query);
  }

  @Post()
  @ApiCreatedResponse({ type: SellerProductDto })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateProductDto,
  ): Promise<SellerProductDto> {
    return this.products.create(user.id, dto);
  }

  @Get(':id')
  @ApiOkResponse({ type: SellerProductDto })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerProductDto> {
    return this.products.get(user.id, id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: SellerProductDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<SellerProductDto> {
    return this.products.update(user.id, id, dto);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerProductDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerProductDto> {
    return this.products.submit(user.id, id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: SellerProductDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  archive(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SellerProductDto> {
    return this.products.archive(user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.products.remove(user.id, id);
  }
}
