import { ApiProperty } from '@nestjs/swagger';
import { AUTH } from '#common/constants/index.js';
import { UserResponseDto } from '#modules/users/dto/user-response.dto.js';

export class AuthResponseDto {
  @ApiProperty() accessToken: string;
  @ApiProperty({ example: AUTH.TOKEN_TYPE }) tokenType: typeof AUTH.TOKEN_TYPE;
  @ApiProperty({ description: 'Access token lifetime in seconds' })
  expiresIn: number;
  @ApiProperty({ type: UserResponseDto }) user: UserResponseDto;
}
