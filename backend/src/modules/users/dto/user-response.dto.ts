import { ApiProperty } from '@nestjs/swagger';
import { ROLE, type Role } from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import type { User } from '#generated/prisma/client.js';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'email' }) email: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: Object.values(ROLE), isArray: true }) roles: Role[];
  @ApiProperty() emailVerified: boolean;
  @ApiProperty() hasPassword: boolean;
  @ApiProperty() createdAt: Date;

  static from(user: User): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      roles: user.roles,
      emailVerified: user.emailVerified,
      hasPassword: user.passwordHash !== null,
      createdAt: user.createdAt,
    };
  }
}

export class UserListResponseDto {
  @ApiProperty({ type: [UserResponseDto] }) items: UserResponseDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
