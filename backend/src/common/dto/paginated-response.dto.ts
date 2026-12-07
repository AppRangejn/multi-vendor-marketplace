import { ApiProperty } from '@nestjs/swagger';

export class PaginationMetaDto {
  @ApiProperty() total: number;
  @ApiProperty() limit: number;
  @ApiProperty() offset: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMetaDto;
}

export const paginate = <T>(
  items: T[],
  total: number,
  query: { limit: number; offset: number },
): Paginated<T> => ({
  items,
  meta: { total, limit: query.limit, offset: query.offset },
});
