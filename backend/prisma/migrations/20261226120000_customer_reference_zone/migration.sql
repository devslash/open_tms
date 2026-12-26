-- Additive migration, no data loss: optional client reference code and zone.
ALTER TABLE "Customer" ADD COLUMN "referenceCode" TEXT,
ADD COLUMN "zone" TEXT;

-- Index for the global search / customer list lookups by code.
CREATE INDEX "Customer_orgId_referenceCode_idx" ON "Customer"("orgId", "referenceCode");
