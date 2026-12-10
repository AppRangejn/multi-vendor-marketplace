-- AlterTable
ALTER TABLE "analytics_daily_seller_sales" ALTER COLUMN "gross_amount" SET DATA TYPE BIGINT,
ALTER COLUMN "refunded_amount" SET DATA TYPE BIGINT,
ALTER COLUMN "commission_amount" SET DATA TYPE BIGINT;

-- AlterTable
ALTER TABLE "analytics_daily_product_sales" ALTER COLUMN "gross_amount" SET DATA TYPE BIGINT;

-- AlterTable
ALTER TABLE "ledger_entries" ALTER COLUMN "amount" SET DATA TYPE BIGINT;

-- AlterTable
ALTER TABLE "payouts" ALTER COLUMN "amount" SET DATA TYPE BIGINT;

