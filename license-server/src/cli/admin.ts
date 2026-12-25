/**
 * Local admin CLI. Runs on the license server host with LICENSE_DATABASE_URL set. There is no admin
 * HTTP API, so an administrator's workstation never holds admin credentials for the licence server.
 *
 *   docker compose --env-file .env run --rm server node dist/cli/admin.js \
 *     create --customer "Transports Exemple" --plan pro --months 12
 */
import { z } from 'zod';
import { createPrismaClient } from '../db/client.js';
import { PrismaLicenseRepository } from '../repositories/PrismaLicenseRepository.js';
import type { LicenseRecord } from '../repositories/LicenseRepository.js';
import { LicenseAdminService } from '../services/LicenseAdminService.js';

const USAGE = `Usage :
  admin create --customer "<nom>" --plan <plan> --months <n> [--features a,b] [--grace-days <n>]
  admin list
  admin revoke <licenseId>
  admin renew <licenseId> --months <n>
  admin rebind <licenseId>
`;

const createSchema = z.object({
  customer: z.string().trim().min(1, 'Nom du client requis').max(200),
  plan: z.string().regex(/^[a-z0-9_-]{1,64}$/, 'Plan : minuscules, chiffres, - et _ uniquement'),
  months: z.number().int().min(1).max(120),
  graceDays: z.number().int().min(0).max(365),
  features: z.array(z.string().regex(/^[a-z0-9_.-]{1,64}$/)).max(100),
});

const monthsSchema = z.number().int().min(1).max(120);

function parseArgs(args: string[]): { positional: string[]; flags: Map<string, string> } {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      flags.set(arg.slice(2), args[i + 1] ?? '');
      i++;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function describe(license: LicenseRecord) {
  return {
    id: license.id,
    client: license.customer,
    plan: license.plan,
    expiresAt: license.expiresAt.toISOString().slice(0, 10),
    bound: license.boundFingerprint ? 'oui' : 'non',
    lastHeartbeat: license.lastHeartbeatAt ? license.lastHeartbeatAt.toISOString() : '-',
    revoked: license.revokedAt ? 'oui' : 'non',
  };
}

async function run(command: string | undefined, rest: string[], service: LicenseAdminService): Promise<void> {
  const { positional, flags } = parseArgs(rest);

  switch (command) {
    case 'create': {
      const parsed = createSchema.safeParse({
        customer: flags.get('customer') ?? '',
        plan: flags.get('plan') ?? '',
        months: Number(flags.get('months')),
        graceDays: flags.has('grace-days') ? Number(flags.get('grace-days')) : 14,
        features: (flags.get('features') ?? '').split(',').map((f) => f.trim()).filter(Boolean),
      });
      if (!parsed.success) fail(parsed.error.issues.map((i) => i.message).join('\n'));
      const created = await service.createLicense({ ...parsed.data, months: parsed.data.months });
      console.log(`Licence créée : ${created.license.id}`);
      console.log(`Client : ${created.license.customer} | Plan : ${created.license.plan} | Expire le : ${created.license.expiresAt.toISOString().slice(0, 10)}`);
      console.log("Code d'activation (affiché une seule fois, à transmettre au client) :");
      console.log(`  ${created.activationCode}`);
      return;
    }
    case 'list': {
      const licenses = await service.list();
      if (licenses.length === 0) console.log('Aucune licence.');
      else console.table(licenses.map(describe));
      return;
    }
    case 'revoke': {
      const id = positional[0];
      if (!id) fail(USAGE);
      const license = await service.revoke(id);
      if (!license) fail('Licence introuvable.');
      console.log(`Licence révoquée : ${license.id}. L'instance sera verrouillée à son prochain heartbeat.`);
      return;
    }
    case 'renew': {
      const id = positional[0];
      const months = monthsSchema.safeParse(Number(flags.get('months')));
      if (!id || !months.success) fail(USAGE);
      const license = await service.renew(id, months.data);
      if (!license) fail('Licence introuvable ou révoquée.');
      console.log(`Licence prolongée jusqu'au ${license.expiresAt.toISOString().slice(0, 10)}. Le nouveau jeton sera transmis au prochain heartbeat.`);
      return;
    }
    case 'rebind': {
      const id = positional[0];
      if (!id) fail(USAGE);
      const result = await service.rebind(id);
      if (!result) fail('Licence introuvable ou révoquée.');
      console.log(`Licence déliée : ${result.license.id}. L'ancienne installation sera verrouillée à son prochain heartbeat.`);
      console.log("Nouveau code d'activation (affiché une seule fois) :");
      console.log(`  ${result.activationCode}`);
      return;
    }
    default:
      console.log(USAGE);
  }
}

async function main(): Promise<void> {
  const databaseUrl = process.env.LICENSE_DATABASE_URL?.trim();
  if (!databaseUrl) fail('LICENSE_DATABASE_URL est requis.');

  const [command, ...rest] = process.argv.slice(2);
  const prisma = createPrismaClient(databaseUrl);
  try {
    await run(command, rest, new LicenseAdminService(new PrismaLicenseRepository(prisma)));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: Error) => fail(`Échec de la commande : ${err.message}`));
