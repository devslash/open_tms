/**
 * Archives the American demo rows so the product only shows Morocco, Europe
 * and Africa data. Nothing is deleted: locations, carriers and shipments are
 * flagged archived and can be restored.
 *
 * Run: npx tsx --env-file=.env src/scripts/archive-non-emea-demo-data.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// The seed writes "USA" for the United States, so accept both forms.
const AMERICAN_COUNTRIES = ['US', 'USA', 'CA', 'CAN', 'MX', 'MEX'];

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!org) throw new Error('Aucune organisation en base.');
  const orgId = org.id;
  const now = new Date();

  const americanLocations = await prisma.location.findMany({
    where: { orgId, country: { in: AMERICAN_COUNTRIES } },
    select: { id: true },
  });
  const locationIds = americanLocations.map(l => l.id);

  const locations = await prisma.location.updateMany({
    where: { orgId, id: { in: locationIds } },
    data: { archived: true, archivedAt: now },
  });

  const carriers = await prisma.carrier.updateMany({
    where: { orgId, country: { in: AMERICAN_COUNTRIES }, isOwnCompany: false },
    data: { archived: true, archivedAt: now },
  });

  const shipments = await prisma.shipment.updateMany({
    where: { orgId, originId: { in: locationIds }, archived: false },
    data: { archived: true, archivedAt: now },
  });

  console.log('Archivé :', {
    lieux: locations.count,
    transporteurs: carriers.count,
    voyages: shipments.count,
  });
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
