import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/index.js';
import { hashActivationCode, generateActivationCode } from '../crypto/activationCode';
import { createPrismaClient } from '../db/client';
import type { ILicenseRepository, BindOutcome } from '../repositories/LicenseRepository';
import { PrismaLicenseRepository } from '../repositories/PrismaLicenseRepository';
import { MemoryLicenseRepository } from './support/MemoryLicenseRepository';

const FP_A = 'a'.repeat(64);
const FP_B = 'b'.repeat(64);
const FP_C = 'c'.repeat(64);
const NOW = new Date('2026-03-01T00:00:00.000Z');

async function seed(repo: ILicenseRepository, codeOverride?: string) {
  const code = codeOverride ?? generateActivationCode();
  const license = await repo.create({
    id: randomUUID(),
    customer: 'Transports Exemple',
    plan: 'pro',
    features: ['tms'],
    graceDays: 14,
    issuedAt: NOW,
    expiresAt: new Date('2027-03-01T00:00:00.000Z'),
    codeHash: hashActivationCode(code),
  });
  return { license, code };
}

async function codeIdFor(repo: ILicenseRepository, code: string): Promise<string> {
  const found = await repo.findByCodeHash(hashActivationCode(code));
  if (!found) throw new Error('code not found in test');
  return found.code.id;
}

function contract(makeRepo: () => Promise<{ repo: ILicenseRepository; reset: () => Promise<void> }>) {
  let repo: ILicenseRepository;
  let reset: () => Promise<void>;

  beforeEach(async () => {
    ({ repo, reset } = await makeRepo());
    await reset();
  });

  it('binds an unconsumed code once and reports raced for the second consumer', async () => {
    const { license, code } = await seed(repo);
    const codeId = await codeIdFor(repo, code);
    expect(await repo.consumeCodeAndBind({ codeId, licenseId: license.id, fingerprint: FP_A, at: NOW })).toBe('bound');
    expect(await repo.consumeCodeAndBind({ codeId, licenseId: license.id, fingerprint: FP_A, at: NOW })).toBe('raced');
  });

  it('records the fingerprint and activation time on the licence', async () => {
    const { license, code } = await seed(repo);
    await repo.consumeCodeAndBind({ codeId: await codeIdFor(repo, code), licenseId: license.id, fingerprint: FP_A, at: NOW });
    const stored = await repo.findById(license.id);
    expect(stored?.boundFingerprint).toBe(FP_A);
    expect(stored?.activatedAt?.getTime()).toBe(NOW.getTime());
  });

  it('leaves the code unconsumed when the licence is revoked', async () => {
    const { license, code } = await seed(repo);
    await repo.revoke(license.id, NOW);
    const codeId = await codeIdFor(repo, code);
    expect(await repo.consumeCodeAndBind({ codeId, licenseId: license.id, fingerprint: FP_A, at: NOW })).toBe('conflict');
    const found = await repo.findByCodeHash(hashActivationCode(code));
    expect(found?.code.consumedAt).toBeNull();
  });

  it('lets exactly one of many simultaneous consumers bind the same fingerprint', async () => {
    const { license, code } = await seed(repo);
    const codeId = await codeIdFor(repo, code);
    const outcomes = await Promise.all(
      Array.from({ length: 5 }, () => repo.consumeCodeAndBind({ codeId, licenseId: license.id, fingerprint: FP_A, at: NOW })),
    );
    expect(outcomes.filter((o: BindOutcome) => o === 'bound')).toHaveLength(1);
    expect(outcomes.filter((o: BindOutcome) => o === 'raced')).toHaveLength(4);
  });

  it('never binds two different fingerprints under simultaneous attempts', async () => {
    const { license, code } = await seed(repo);
    const codeId = await codeIdFor(repo, code);
    const outcomes = await Promise.all([FP_A, FP_B, FP_C].map((fingerprint) =>
      repo.consumeCodeAndBind({ codeId, licenseId: license.id, fingerprint, at: NOW })));
    expect(outcomes.filter((o) => o === 'bound')).toHaveLength(1);
    const stored = await repo.findById(license.id);
    expect([FP_A, FP_B, FP_C]).toContain(stored?.boundFingerprint);
  });

  it('rebind unbinds the licence and invalidates codes that were never used', async () => {
    const { license, code } = await seed(repo);
    await repo.consumeCodeAndBind({ codeId: await codeIdFor(repo, code), licenseId: license.id, fingerprint: FP_A, at: NOW });

    const fresh = generateActivationCode();
    const rebound = await repo.rebind(license.id, hashActivationCode(fresh));
    expect(rebound?.boundFingerprint).toBeNull();
    expect(rebound?.activatedAt).toBeNull();

    const newCode = await repo.findByCodeHash(hashActivationCode(fresh));
    expect(newCode?.code.consumedAt).toBeNull();
    expect(newCode?.license.id).toBe(license.id);
  });

  it('rebind removes an outstanding unused code', async () => {
    const { license, code } = await seed(repo);
    await repo.rebind(license.id, hashActivationCode(generateActivationCode()));
    expect(await repo.findByCodeHash(hashActivationCode(code))).toBeNull();
  });

  it('refuses to rebind or renew a revoked licence', async () => {
    const { license } = await seed(repo);
    await repo.revoke(license.id, NOW);
    expect(await repo.rebind(license.id, hashActivationCode(generateActivationCode()))).toBeNull();
    expect(await repo.renew(license.id, { issuedAt: NOW, expiresAt: NOW })).toBeNull();
  });

  it('renews the expiry and issue date of an active licence', async () => {
    const { license } = await seed(repo);
    const later = new Date('2028-03-01T00:00:00.000Z');
    const renewed = await repo.renew(license.id, { issuedAt: NOW, expiresAt: later });
    expect(renewed?.expiresAt.getTime()).toBe(later.getTime());
  });

  it('returns null for an unknown licence id', async () => {
    expect(await repo.findById(randomUUID())).toBeNull();
    expect(await repo.revoke(randomUUID(), NOW)).toBeNull();
  });
}

describe('repository contract: memory', () => {
  contract(async () => {
    const repo = new MemoryLicenseRepository();
    return { repo, reset: async () => { repo.licenses.clear(); repo.codes.clear(); } };
  });
});

/**
 * Runs the same contract against PostgreSQL. Needs LICENSE_TEST_DATABASE_URL pointing at a
 * throwaway database that has the migrations applied. The database name must contain "test": the
 * suite deletes every row before each case, so it refuses to run against anything else.
 */
const testUrl = process.env.LICENSE_TEST_DATABASE_URL ?? '';
if (testUrl && !/_test/i.test(new URL(testUrl).pathname)) {
  throw new Error('LICENSE_TEST_DATABASE_URL doit pointer vers une base jetable dont le nom contient "_test".');
}
const prismaDescribe = testUrl ? describe : describe.skip;

prismaDescribe('repository contract: PostgreSQL', () => {
  let client: PrismaClient | null = null;
  const prisma = (): PrismaClient => (client ??= createPrismaClient(testUrl));

  afterAll(async () => {
    await client?.$disconnect();
  });
  contract(async () => ({
    repo: new PrismaLicenseRepository(prisma()),
    reset: async () => {
      await prisma().activationCode.deleteMany({});
      await prisma().license.deleteMany({});
    },
  }));
});
