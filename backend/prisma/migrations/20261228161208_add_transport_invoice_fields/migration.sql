-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "paymentMethod" TEXT,
ADD COLUMN     "settlementDate" TIMESTAMP(3),
ADD COLUMN     "totalInWords" TEXT,
ADD COLUMN     "vatExemptionArticle" TEXT;

-- AlterTable
ALTER TABLE "InvoiceLineItem" ADD COLUMN     "distanceKm" INTEGER,
ADD COLUMN     "lineDate" TIMESTAMP(3),
ADD COLUMN     "lineReference" TEXT,
ADD COLUMN     "placeFrom" TEXT,
ADD COLUMN     "placeTo" TEXT,
ADD COLUMN     "trailerPlate" TEXT;

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "companyCapital" TEXT,
ADD COLUMN     "companyCnssNumber" TEXT,
ADD COLUMN     "companyGsmNumbers" TEXT,
ADD COLUMN     "companyIceNumber" TEXT,
ADD COLUMN     "companyIfNumber" TEXT,
ADD COLUMN     "companyLotAddress" TEXT,
ADD COLUMN     "companyLotCity" TEXT,
ADD COLUMN     "companyPatenteNumber" TEXT,
ADD COLUMN     "companyRcNumber" TEXT;
