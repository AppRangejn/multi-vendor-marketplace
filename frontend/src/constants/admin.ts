import type { ChipColor } from './chip';
import {
  SELLER_APPLICATION_STATUS,
  type SellerApplicationStatus,
} from './seller';

export const SELLER_APPLICATION_STATUS_LABEL: Readonly<
  Record<SellerApplicationStatus, string>
> = {
  [SELLER_APPLICATION_STATUS.PENDING]: 'Очікує',
  [SELLER_APPLICATION_STATUS.APPROVED]: 'Схвалено',
  [SELLER_APPLICATION_STATUS.REJECTED]: 'Відхилено',
};

export const SELLER_APPLICATION_STATUS_COLOR: Readonly<
  Record<SellerApplicationStatus, ChipColor>
> = {
  [SELLER_APPLICATION_STATUS.PENDING]: 'warning',
  [SELLER_APPLICATION_STATUS.APPROVED]: 'success',
  [SELLER_APPLICATION_STATUS.REJECTED]: 'error',
};

export const EXPORT_FORMAT = {
  CSV: 'csv',
  JSON: 'json',
} as const;

export type ExportFormat = (typeof EXPORT_FORMAT)[keyof typeof EXPORT_FORMAT];

export const EXPORT_FORMAT_LABEL: Readonly<Record<ExportFormat, string>> = {
  [EXPORT_FORMAT.CSV]: 'CSV',
  [EXPORT_FORMAT.JSON]: 'JSON',
};

export const ADMIN_PAGE_SIZE = 20;
export const ANALYTICS_TOP_LIMIT = 5;
export const ANALYTICS_DEFAULT_DAYS = 30;
export const EXPORT_FALLBACK_FILENAME = 'marketplace-report';
