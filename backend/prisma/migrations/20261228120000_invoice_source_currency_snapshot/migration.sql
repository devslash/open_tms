-- Preserve the source-currency amounts used to calculate an issued invoice.
-- Nullable for legacy invoices; no existing financial amounts are rewritten.
ALTER TABLE "Invoice"
  ADD COLUMN "sourceSubtotalCents" INTEGER,
  ADD COLUMN "sourceCurrency" TEXT;

ALTER TABLE "InvoiceLineItem"
  ADD COLUMN "sourceAmountCents" INTEGER;
