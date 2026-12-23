-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "annualRevenueCents" INTEGER,
ADD COLUMN     "customerType" TEXT NOT NULL DEFAULT 'company',
ADD COLUMN     "taxCertificateValidUntil" TIMESTAMP(3),
ADD COLUMN     "withholdsVat" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "customerType" TEXT,
ADD COLUMN     "netToPayCents" INTEGER,
ADD COLUMN     "paymentConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "paymentConfirmedBy" TEXT,
ADD COLUMN     "rasIsCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rasIsRate" DECIMAL(5,2),
ADD COLUMN     "rasVatCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rasVatRate" DECIMAL(5,2),
ADD COLUMN     "serviceNature" TEXT,
ADD COLUMN     "vatCapturedCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "vatDeferredCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "rasIsCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rasVatCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "settlementType" TEXT;
