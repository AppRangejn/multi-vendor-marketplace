-- CreateIndex
CREATE INDEX "seller_orders_status_shipped_at_idx" ON "seller_orders"("status", "shipped_at");
