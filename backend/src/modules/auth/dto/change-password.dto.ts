import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { PASSWORD_POLICY } from '#common/constants/index.js';

export class ChangePasswordDto {
  @ApiPropertyOptional({
    maxLength: PASSWORD_POLICY.MAX_LENGTH,
    description: 'Required when the account already has a password',
  })
  @IsOptional()
  @IsString()
  @Length(1, PASSWORD_POLICY.MAX_LENGTH)
  currentPassword?: string;

  @ApiProperty({
    minLength: PASSWORD_POLICY.MIN_LENGTH,
    maxLength: PASSWORD_POLICY.MAX_LENGTH,
  })
  @IsString()
  @Length(PASSWORD_POLICY.MIN_LENGTH, PASSWORD_POLICY.MAX_LENGTH)
  newPassword: string;
}
