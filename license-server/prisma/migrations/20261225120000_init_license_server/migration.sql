-- Table roles: License = authoritative mutable (one row per licence, primary key only); ActivationCode = ledger-like (one row per code, codeHash unique for lookup and correctness, licenseId index for cascade and rebind). Plain SHA-256 of the code is stored, never the code. Initial migration for the licence server database.

-- CreateTable
CREATE TABLE "License" (
    "id" TEXT NOT NULL,
    "customer" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "features" TEXT[],
    "graceDays" INTEGER NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "boundFingerprint" TEXT,
    "activatedAt" TIMESTAMP(3),
    "lastHeartbeatAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "License_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivationCode" (
    "id" TEXT NOT NULL,
    "licenseId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivationCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ActivationCode_codeHash_key" ON "ActivationCode"("codeHash");

-- CreateIndex
CREATE INDEX "ActivationCode_licenseId_idx" ON "ActivationCode"("licenseId");

-- AddForeignKey
ALTER TABLE "ActivationCode" ADD CONSTRAINT "ActivationCode_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE CASCADE ON UPDATE CASCADE;

