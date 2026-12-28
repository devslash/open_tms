-- Actual leg mileage and the invoice-time route snapshot are optional and additive.
-- Existing shipments and invoices retain their current data.
ALTER TABLE "ShipmentStop"
  ADD COLUMN "distanceKmFromPrevious" INTEGER;

ALTER TABLE "Invoice"
  ADD COLUMN "transportSnapshot" JSONB;
