import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length } from 'class-validator';
import { USER_LIMITS } from '#common/constants/index.js';

export class UpdateProfileDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: USER_LIMITS.NAME_MAX_LENGTH })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, USER_LIMITS.NAME_MAX_LENGTH)
  name?: string;
}
