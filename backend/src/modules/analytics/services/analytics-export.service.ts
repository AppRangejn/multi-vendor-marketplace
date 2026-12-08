import { Injectable } from '@nestjs/common';
import {
  ANALYTICS_RULES,
  EXPORT_FORMAT,
  type ExportFormat,
} from '#common/constants/index.js';
import type {
  AnalyticsPeriodQueryDto,
  AnalyticsReportDto,
} from '../dto/analytics.dto.js';
import { AnalyticsRepository } from '../repositories/analytics.repository.js';
import { resolvePeriod, withNet } from './analytics-math.js';
import { AnalyticsService } from './analytics.service.js';

export interface ExportFile {
  filename: string;
  format: ExportFormat;
  body: string;
}

export const CSV_SECTION = {
  SUMMARY: 'summary',
  SELLER: 'seller',
  PRODUCT: 'product',
  DAILY: 'daily',
} as const;

const CSV_COLUMNS = [
  'section',
  'periodFrom',
  'periodTo',
  'day',
  'sellerId',
  'storeName',
  'productId',
  'title',
  'ordersCount',
  'unitsSold',
  'grossAmount',
  'refundedAmount',
  'netAmount',
  'commissionAmount',
  'sellerEarnings',
  'platformRevenue',
  'cartsCreated',
  'ordersPlaced',
  'ordersPaid',
  'cartToOrderRate',
  'paymentSuccessRate',
] as const;

type CsvValue = string | number | null | undefined;
type CsvColumn = (typeof CSV_COLUMNS)[number];
type CsvSection = (typeof CSV_SECTION)[keyof typeof CSV_SECTION];
export type CsvRow = Partial<Record<CsvColumn, CsvValue>>;

const csvRow = (section: CsvSection, ...sources: object[]): CsvRow => {
  const row: CsvRow = { section };
  for (const source of sources) {
    for (const column of CSV_COLUMNS) {
      if (column in source) {
        row[column] = (source as Record<CsvColumn, CsvValue>)[column];
      }
    }
  }
  return row;
};

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const csvCell = (value: CsvValue): string => {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const csvLine = (row: CsvRow): string =>
  CSV_COLUMNS.map((column) => csvCell(row[column])).join(',');

export const reportRows = (report: AnalyticsReportDto): CsvRow[] => {
  const { summary } = report;
  return [
    csvRow(
      CSV_SECTION.SUMMARY,
      { periodFrom: summary.period.from, periodTo: summary.period.to },
      summary.sales,
      { platformRevenue: summary.platformRevenue },
      summary.funnel,
    ),
    ...report.sellers.map((seller) => csvRow(CSV_SECTION.SELLER, seller)),
    ...report.topProducts.map((product) =>
      csvRow(CSV_SECTION.PRODUCT, product),
    ),
    ...report.daily.map((day) => csvRow(CSV_SECTION.DAILY, day)),
  ];
};

export const toCsv = (rows: readonly CsvRow[]): string =>
  [CSV_COLUMNS.join(','), ...rows.map(csvLine)].join('\r\n') + '\r\n';

@Injectable()
export class AnalyticsExportService {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly repository: AnalyticsRepository,
  ) {}

  async export(
    query: AnalyticsPeriodQueryDto,
    format: ExportFormat,
  ): Promise<ExportFile> {
    const period = resolvePeriod(query);
    const filename = `marketplace-report-${period.from}_${period.to}.${format}`;
    const [summary, sellers, topProducts, daily] = await Promise.all([
      this.analytics.summary(period),
      this.analytics.allSellers(period),
      this.repository.topProducts(period, ANALYTICS_RULES.TOP_LIMIT),
      this.repository.dailySales(period),
    ]);
    const report: AnalyticsReportDto = {
      generatedAt: new Date().toISOString(),
      summary,
      sellers,
      topProducts,
      daily: daily.map((day) => withNet(day)),
    };
    if (format === EXPORT_FORMAT.CSV) {
      return { filename, format, body: toCsv(reportRows(report)) };
    }
    return { filename, format, body: JSON.stringify(report, null, 2) };
  }
}
