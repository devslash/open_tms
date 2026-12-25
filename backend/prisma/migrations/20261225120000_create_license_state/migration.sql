-- Table role: authoritative mutable, single row (id = 1). Holds this instance's licence state:
-- the random instance secret used in the fingerprint, the last valid licence token and the last
-- successful heartbeat. Read on boot and by the periodic check, written on activation and heartbeat.
-- No secondary index: the primary key is the only access path. Additive migration, no data loss.

-- CreateTable
CREATE TABLE "LicenseState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "instanceSecret" TEXT NOT NULL,
    "token" TEXT,
    "licenseId" TEXT,
    "activatedAt" TIMESTAMP(3),
    "lastHeartbeatAt" TIMESTAMP(3),
    "heartbeatStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LicenseState_pkey" PRIMARY KEY ("id")
);
