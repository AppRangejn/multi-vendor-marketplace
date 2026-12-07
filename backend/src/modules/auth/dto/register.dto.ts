import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { PASSWORD_POLICY, USER_LIMITS } from '#common/constants/index.js';

const EMAIL_MAX_LENGTH = 254;

export const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @ApiProperty({ format: 'email', example: 'jane@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email: string;

  @ApiProperty({
    minLength: PASSWORD_POLICY.MIN_LENGTH,
    maxLength: PASSWORD_POLICY.MAX_LENGTH,
    example: 'Password123!',
  })
  @IsString()
  @Length(PASSWORD_POLICY.MIN_LENGTH, PASSWORD_POLICY.MAX_LENGTH)
  password: string;

  @ApiProperty({ maxLength: USER_LIMITS.NAME_MAX_LENGTH, example: 'Jane Doe' })
  @Transform(trim)
  @IsString()
  @Length(1, USER_LIMITS.NAME_MAX_LENGTH)
  name: string;
}
