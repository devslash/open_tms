/**
 * Loads the Morocco and Europe demo dataset (15 trips) into the existing organisation.
 * The dataset itself lives in ./demo/moroccanDemoDataset.ts and is shared with
 * comprehensive-seed.ts and the dev route POST /api/v1/seed.
 *
 * Run: npm -w backend run seed:morocco
 */

import { PrismaClient } from '@prisma/client';
import { seedMoroccanDemoDataset } from './demo/moroccanDemoDataset.js';

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!org) throw new Error('Aucune organisation en base. Lancez d’abord le seed de base.');

  const counts = await seedMoroccanDemoDataset(prisma, org.id);
  console.log('Données de démonstration prêtes :', counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
