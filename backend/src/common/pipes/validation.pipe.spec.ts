import type { ArgumentMetadata } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, Min, ValidateNested } from 'class-validator';
import { ERROR_CODE } from '#common/constants/index.js';
import { RequestValidationException } from '#common/exceptions/app.exception.js';
import { createValidationPipe } from './validation.pipe.js';

class ItemDto {
  @IsInt() @Min(1) quantity: number;
}

class BodyDto {
  @IsString() name: string;
  @ValidateNested({ each: true }) @Type(() => ItemDto) items: ItemDto[];
}

const meta: ArgumentMetadata = { type: 'body', metatype: BodyDto };

describe('createValidationPipe', () => {
  const pipe = createValidationPipe();

  it('flattens nested errors into field paths', async () => {
    const error = await pipe
      .transform({ name: 1, items: [{ quantity: 0 }] }, meta)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(RequestValidationException);
    const ex = error as RequestValidationException;
    expect(ex.code).toBe(ERROR_CODE.VALIDATION_FAILED);
    expect(ex.details).toEqual([
      { field: 'name', errors: ['name must be a string'] },
      {
        field: 'items.0.quantity',
        errors: ['quantity must not be less than 1'],
      },
    ]);
  });

  it('rejects unknown fields', async () => {
    const error = await pipe
      .transform({ name: 'a', items: [], isAdmin: true }, meta)
      .catch((e: unknown) => e);

    expect((error as RequestValidationException).details).toEqual([
      { field: 'isAdmin', errors: ['property isAdmin should not exist'] },
    ]);
  });

  it('returns a typed instance for valid input', async () => {
    const result: unknown = await pipe.transform(
      { name: 'a', items: [{ quantity: 2 }] },
      meta,
    );
    expect(result).toBeInstanceOf(BodyDto);
  });
});
