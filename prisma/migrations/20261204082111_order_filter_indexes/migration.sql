-- DropIndex
DROP INDEX "orders_provider_status_idx";

-- DropIndex
DROP INDEX "orders_status_created_at_idx";

-- CreateIndex
CREATE INDEX "orders_status_created_at_id_idx" ON "orders"("status", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "orders_provider_status_created_at_id_idx" ON "orders"("provider", "status", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "orders_provider_created_at_id_idx" ON "orders"("provider", "created_at" DESC, "id" DESC);
