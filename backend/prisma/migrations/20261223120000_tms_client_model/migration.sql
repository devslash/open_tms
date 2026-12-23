-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_invoiceId_fkey";

-- AlterTable
ALTER TABLE "CarrierInvoice" ADD COLUMN     "exchangeRate" DECIMAL(12,6),
ADD COLUMN     "taxRate" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "exchangeRate" DECIMAL(12,6),
ADD COLUMN     "taxRate" DECIMAL(5,2),
ADD COLUMN     "withholdingCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Load" ADD COLUMN     "trailerId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "carrierInvoiceId" TEXT,
ALTER COLUMN "invoiceId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "cmrNumber" TEXT,
ADD COLUMN     "invoiceId" TEXT,
ADD COLUMN     "travelExpensesCents" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Trailer" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "carrierId" TEXT,
    "plate" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'semi',
    "capacityKg" INTEGER,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trailer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
