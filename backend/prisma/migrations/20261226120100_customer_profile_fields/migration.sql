-- Additive migration, no data loss: commercial profile fields captured on the customer form.
ALTER TABLE "Customer" ADD COLUMN "industry" TEXT,
ADD COLUMN "contactName" TEXT,
ADD COLUMN "phone" TEXT,
ADD COLUMN "defaultMode" TEXT DEFAULT 'FTL',
ADD COLUMN "notes" TEXT;
