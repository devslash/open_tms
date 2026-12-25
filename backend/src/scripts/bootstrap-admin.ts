/**
 * First-run bootstrap for a fresh instance: system roles, one organisation and its first admin.
 *
 * The client image has no demo seed, so a new database is empty after `prisma migrate deploy`.
 * This script creates only what is needed to log in and configure the instance; every other
 * record (users, customers, carriers, shipment types...) is created in the application.
 *
 * Refuses to run when a user already exists, so it can never reset or duplicate an account.
 *
 *   node dist/scripts/bootstrap-admin.js \
 *     --email admin@exemple.fr --password '...' --org 'Transports Exemple' --type shipper
 */
import { createHmac, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { PrismaClient } from '@prisma/client';
import { seedSystemRoles } from '../auth/seedRoles.js';

const ORG_TYPES = ['shipper', 'broker', 'carrier', '3pl'] as const;

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = createHmac('sha256', salt).update(password).digest('hex');
  return `${salt}:${hash}`;
}

function validatePassword(password: string): string[] {
  const errors: string[] = [];
  if (password.length < 8) errors.push('au moins 8 caracteres');
  if (password.length > 128) errors.push('moins de 128 caracteres');
  if (!/[A-Z]/.test(password)) errors.push('une majuscule');
  if (!/[a-z]/.test(password)) errors.push('une minuscule');
  if (!/[0-9]/.test(password)) errors.push('un chiffre');
  return errors;
}

function fail(message: string): never {
  console.error(`bootstrap-admin: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      password: { type: 'string' },
      org: { type: 'string', default: 'Fleetexia' },
      type: { type: 'string', default: 'shipper' },
      firstName: { type: 'string', default: 'Admin' },
      lastName: { type: 'string', default: 'Fleetexia' },
      timezone: { type: 'string', default: 'Europe/Paris' },
    },
  });

  const email = values.email?.trim().toLowerCase();
  const password = values.password;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail('--email valide requis');
  }
  if (!password) fail('--password requis');
  const passwordErrors = validatePassword(password);
  if (passwordErrors.length > 0) {
    fail(`mot de passe trop faible (${passwordErrors.join(', ')})`);
  }
  const orgType = values.type ?? 'shipper';
  if (!(ORG_TYPES as readonly string[]).includes(orgType)) {
    fail(`--type doit etre l'un de : ${ORG_TYPES.join(', ')}`);
  }
  const orgName = values.org?.trim();
  if (!orgName) fail('--org requis');

  const prisma = new PrismaClient();
  try {
    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
      fail('un utilisateur existe deja : la commande ne s execute que sur une instance vierge');
    }

    await seedSystemRoles(prisma);

    const org = await prisma.organization.create({
      data: { name: orgName, organizationType: orgType },
    });

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: hashPassword(password),
        firstName: values.firstName?.trim() || 'Admin',
        lastName: values.lastName?.trim() || 'Fleetexia',
        organizationId: org.id,
        timezone: values.timezone ?? 'Europe/Paris',
      },
    });

    const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
    if (!adminRole) fail('role systeme "admin" introuvable apres le seed des roles');

    await prisma.userRole.create({
      data: { userId: user.id, roleId: adminRole.id },
    });

    console.log(`Organisation creee : ${org.name} (${org.id})`);
    console.log(`Administrateur cree : ${user.email}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('bootstrap-admin: echec', err instanceof Error ? err.message : err);
  process.exit(1);
});
