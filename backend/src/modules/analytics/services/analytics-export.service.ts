import { Injectable } from '@nestjs/common';
import {
  ANALYTICS_RULES,
  EXPORT_FORMAT,
  type ExportFormat,
} from '#common/constants/index.js';
import type {
  AnalyticsPeriodQueryDto,
  AnalyticsReportDto,
  SellerSalesDto,
} from '../dto/analytics.dto.js';
import { AnalyticsRepository } from '../repositories/analytics.repository.js';
import { resolvePeriod, withNet } from './analytics-math.js';
import { AnalyticsService } from './analytics.service.js';

export interface ExportFile {
  filename: string;
  format: ExportFormat;
  body: string;
}

const CSV_COLUMNS: readonly (keyof SellerSalesDto)[] = [
  'sellerId',
  'storeName',
  'ordersCount',
  'unitsSold',
  'grossAmount',
  'refundedAmount',
  'netAmount',
  'commissionAmount',
  'sellerEarnings',
];

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const csvCell = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (rows: readonly SellerSalesDto[]): string =>
  [
    CSV_COLUMNS.join(','),
    ...rows.map((row) => CSV_COLUMNS.map((c) => csvCell(row[c])).join(',')),
  ].join('\r\n') + '\r\n';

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
    const sellers = await this.analytics.allSellers(period);
    if (format === EXPORT_FORMAT.CSV) {
      return { filename, format, body: toCsv(sellers) };
    }
    const [summary, topProducts, daily] = await Promise.all([
      this.analytics.summary(period),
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
    return { filename, format, body: JSON.stringify(report, null, 2) };
  }
}
