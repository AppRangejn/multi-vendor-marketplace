import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ERROR_CODE, type ErrorCode } from '#common/constants/index.js';

export class ApiErrorResponseDto {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({
    enum: Object.values(ERROR_CODE),
    example: ERROR_CODE.NOT_FOUND,
  })
  code: ErrorCode;

  @ApiProperty({ example: 'Product not found' })
  message: string;

  @ApiPropertyOptional({
    description: 'Extra context, e.g. per-field validation errors',
  })
  details?: unknown;

  @ApiProperty({
    nullable: true,
    example: '0193f0c2-6c1e-7b9e-9a7e-1f0c2a3b4c5d',
  })
  correlationId: string | null;

  @ApiProperty({ example: '/api/v1/products/123' })
  path: string;

  @ApiProperty({ example: '2026-12-07T12:00:00.000Z' })
  timestamp: string;
}
