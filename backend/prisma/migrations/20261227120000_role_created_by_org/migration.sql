-- Additive migration, no data loss: track which tenant created each custom role
-- so that only the creating org can modify/delete its own custom roles.
-- System roles (isSystem = true) keep createdByOrgId = NULL and are managed in code.
ALTER TABLE "Role" ADD COLUMN "createdByOrgId" TEXT;

-- Index for fast lookup of roles by creating tenant.
CREATE INDEX "Role_createdByOrgId_idx" ON "Role"("createdByOrgId");
