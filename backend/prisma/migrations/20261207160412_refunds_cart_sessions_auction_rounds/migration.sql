-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'REFUNDED';

-- AlterEnum
ALTER TYPE "SellerOrderStatus" ADD VALUE 'REFUNDED';

-- DropIndex
DROP INDEX "bids_auction_id_amount_idx";

-- AlterTable
ALTER TABLE "auctions" ADD COLUMN     "round" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "bids" ADD COLUMN     "round" INTEGER NOT NULL DEFAULT 1;

UPDATE "bids" SET "round" = "auctions"."round" FROM "auctions" WHERE "auctions"."product_id" = "bids"."auction_id";

ALTER TABLE "bids" ALTER COLUMN "round" DROP DEFAULT;

-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "session_started_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ledger_entries" ADD COLUMN     "seller_order_item_id" UUID;

-- CreateIndex
CREATE INDEX "bids_auction_id_round_amount_idx" ON "bids"("auction_id", "round", "amount" DESC);

-- CreateIndex
CREATE INDEX "ledger_entries_seller_order_item_id_idx" ON "ledger_entries"("seller_order_item_id");

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_seller_order_item_id_fkey" FOREIGN KEY ("seller_order_item_id") REFERENCES "seller_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "auctions" ADD CONSTRAINT "auctions_round_positive" CHECK ("round" >= 1);
ALTER TABLE "bids" ADD CONSTRAINT "bids_round_positive" CHECK ("round" >= 1);
