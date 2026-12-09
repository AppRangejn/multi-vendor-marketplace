-- DropIndex
DROP INDEX "outbox_events_unpublished_idx";

-- AlterTable
ALTER TABLE "outbox_events" ADD COLUMN     "quarantined_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "outbox_events_unpublished_idx" ON "outbox_events"("created_at") WHERE (published_at IS NULL AND quarantined_at IS NULL);

-- CreateIndex
CREATE INDEX "outbox_events_quarantined_idx" ON "outbox_events"("created_at") WHERE (quarantined_at IS NOT NULL);
