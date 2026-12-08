export interface ApiError {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
  correlationId: string;
  path: string;
  timestamp: string;
}

export interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface ValidationErrorDetail {
  field: string;
  errors: string[];
}
