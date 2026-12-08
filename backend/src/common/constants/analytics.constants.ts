export const ANALYTICS_RULES = {
  DEFAULT_PERIOD_DAYS: 30,
  MAX_PERIOD_DAYS: 366,
  TOP_LIMIT: 5,
  MAX_TOP_LIMIT: 50,
  CHART_DAYS: 30,
} as const;

export const ORDER_SOURCE = {
  CART: 'CART',
  AUCTION: 'AUCTION',
} as const;
export type OrderSource = (typeof ORDER_SOURCE)[keyof typeof ORDER_SOURCE];

export const EXPORT_FORMAT = {
  CSV: 'csv',
  JSON: 'json',
} as const;
export type ExportFormat = (typeof EXPORT_FORMAT)[keyof typeof EXPORT_FORMAT];

export const EXPORT_CONTENT_TYPE: Readonly<Record<ExportFormat, string>> = {
  csv: 'text/csv; charset=utf-8',
  json: 'application/json; charset=utf-8',
};
