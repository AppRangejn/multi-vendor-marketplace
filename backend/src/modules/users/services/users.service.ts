import { Injectable } from '@nestjs/common';
import { paginate } from '#common/dto/paginated-response.dto.js';
import type { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import { EntityNotFoundException } from '#common/exceptions/app.exception.js';
import type { User } from '#generated/prisma/client.js';
import type { UpdateProfileDto } from '../dto/update-profile.dto.js';
import { UserResponseDto } from '../dto/user-response.dto.js';
import { UsersRepository } from '../repositories/users.repository.js';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async getById(id: string): Promise<User> {
    const user = await this.users.findById(id);
    if (!user) throw new EntityNotFoundException('User');
    return user;
  }

  async getProfile(id: string): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.getById(id));
  }

  async updateProfile(
    id: string,
    dto: UpdateProfileDto,
  ): Promise<UserResponseDto> {
    await this.getById(id);
    return UserResponseDto.from(
      await this.users.update(id, { name: dto.name }),
    );
  }

  async list(query: PaginationQueryDto) {
    const { items, total } = await this.users.list(query);
    return paginate(
      items.map((user) => UserResponseDto.from(user)),
      total,
      query,
    );
  }
}
