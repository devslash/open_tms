import type { PrismaClient } from '../../generated/prisma/index.js';
import type { BindOutcome, ILicenseRepository, LicenseRecord, NewLicense } from './LicenseRepository.js';

/** Thrown inside the transaction to roll back a consumption when the binding turns out to be impossible. */
class BindRaceError extends Error {}

export class PrismaLicenseRepository implements ILicenseRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: NewLicense): Promise<LicenseRecord> {
    return this.prisma.license.create({
      data: {
        id: input.id,
        customer: input.customer,
        plan: input.plan,
        features: input.features,
        graceDays: input.graceDays,
        issuedAt: input.issuedAt,
        expiresAt: input.expiresAt,
        activationCodes: { create: { codeHash: input.codeHash } },
      },
    });
  }

  async findByCodeHash(codeHash: string) {
    const code = await this.prisma.activationCode.findUnique({
      where: { codeHash },
      include: { license: true },
    });
    if (!code) return null;
    const { license, ...codeRecord } = code;
    return { code: codeRecord, license };
  }

  findById(id: string): Promise<LicenseRecord | null> {
    return this.prisma.license.findUnique({ where: { id } });
  }

  list(): Promise<LicenseRecord[]> {
    return this.prisma.license.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async consumeCodeAndBind(input: {
    codeId: string;
    licenseId: string;
    fingerprint: string;
    at: Date;
  }): Promise<BindOutcome> {
    const current = await this.prisma.license.findUnique({ where: { id: input.licenseId } });
    if (!current || current.revokedAt || (current.boundFingerprint && current.boundFingerprint !== input.fingerprint)) {
      return 'conflict';
    }

    try {
      return await this.prisma.$transaction(async (tx): Promise<BindOutcome> => {
        const consumed = await tx.activationCode.updateMany({
          where: { id: input.codeId, consumedAt: null },
          data: { consumedAt: input.at },
        });
        if (consumed.count === 0) return 'raced';

        const bound = await tx.license.updateMany({
          where: { id: input.licenseId, revokedAt: null, boundFingerprint: null },
          data: { boundFingerprint: input.fingerprint, activatedAt: input.at },
        });
        if (bound.count === 1) return 'bound';

        const latest = await tx.license.findUnique({ where: { id: input.licenseId } });
        if (latest && !latest.revokedAt && latest.boundFingerprint === input.fingerprint) return 'bound';

        // Bound elsewhere or revoked between the read above and this write. Roll back so the code
        // is not burned by a request that did not bind anything.
        throw new BindRaceError();
      });
    } catch (err) {
      if (err instanceof BindRaceError) return 'conflict';
      throw err;
    }
  }

  async recordHeartbeat(id: string, at: Date): Promise<void> {
    await this.prisma.license.updateMany({ where: { id }, data: { lastHeartbeatAt: at } });
  }

  async revoke(id: string, at: Date): Promise<LicenseRecord | null> {
    const license = await this.prisma.license.findUnique({ where: { id } });
    if (!license) return null;
    if (license.revokedAt) return license;
    return this.prisma.license.update({ where: { id }, data: { revokedAt: at } });
  }

  async renew(id: string, input: { issuedAt: Date; expiresAt: Date }): Promise<LicenseRecord | null> {
    const license = await this.prisma.license.findUnique({ where: { id } });
    if (!license || license.revokedAt) return null;
    return this.prisma.license.update({
      where: { id },
      data: { issuedAt: input.issuedAt, expiresAt: input.expiresAt },
    });
  }

  async rebind(id: string, codeHash: string): Promise<LicenseRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const license = await tx.license.findUnique({ where: { id } });
      if (!license || license.revokedAt) return null;
      await tx.activationCode.deleteMany({ where: { licenseId: id, consumedAt: null } });
      await tx.activationCode.create({ data: { licenseId: id, codeHash } });
      return tx.license.update({
        where: { id },
        data: { boundFingerprint: null, activatedAt: null },
      });
    });
  }
}
