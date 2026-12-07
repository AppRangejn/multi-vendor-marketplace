import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_POLICY } from '#common/constants/index.js';
import { normalizeEmail } from './register.dto.js';

export class LoginDto {
  @ApiProperty({ format: 'email', example: 'customer@marketplace.local' })
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(1)
  @MaxLength(PASSWORD_POLICY.MAX_LENGTH)
  password: string;
}
