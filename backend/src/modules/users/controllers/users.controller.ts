import { Body, Controller, Get, Patch, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ROLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Roles } from '#common/decorators/roles.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { UpdateProfileDto } from '../dto/update-profile.dto.js';
import {
  UserListResponseDto,
  UserResponseDto,
} from '../dto/user-response.dto.js';
import { UsersService } from '../services/users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOkResponse({ type: UserResponseDto })
  me(@CurrentUser() user: AuthUser): Promise<UserResponseDto> {
    return this.users.getProfile(user.id);
  }

  @Patch('me')
  @ApiOkResponse({ type: UserResponseDto })
  updateMe(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserResponseDto> {
    return this.users.updateProfile(user.id, dto);
  }

  @Get()
  @Roles(ROLE.ADMIN)
  @ApiOkResponse({ type: UserListResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  list(@Query() query: PaginationQueryDto): Promise<UserListResponseDto> {
    return this.users.list(query);
  }
}
