import { randomUUID } from 'node:crypto';
import type {
  ActivationCodeRecord,
  BindOutcome,
  ILicenseRepository,
  LicenseRecord,
  NewLicense,
} from '../../repositories/LicenseRepository.js';

/**
 * In-memory repository with the same rules as PrismaLicenseRepository. Node runs one callback at a
 * time, so the conditional steps below are atomic here by construction. The shared repository
 * contract test runs against both implementations, so a rule that differs between them fails.
 */
export class MemoryLicenseRepository implements ILicenseRepository {
  readonly licenses = new Map<string, LicenseRecord>();
  readonly codes = new Map<string, ActivationCodeRecord & { codeHash: string }>();

  async create(input: NewLicense): Promise<LicenseRecord> {
    const now = new Date();
    const license: LicenseRecord = {
      id: input.id,
      customer: input.customer,
      plan: input.plan,
      features: [...input.features],
      graceDays: input.graceDays,
      issuedAt: input.issuedAt,
      expiresAt: input.expiresAt,
      boundFingerprint: null,
      activatedAt: null,
      lastHeartbeatAt: null,
      revokedAt: null,
      createdAt: now,
    };
    this.licenses.set(license.id, license);
    this.addCode(license.id, input.codeHash);
    return { ...license };
  }

  async findByCodeHash(codeHash: string) {
    const code = [...this.codes.values()].find((c) => c.codeHash === codeHash);
    if (!code) return null;
    const license = this.licenses.get(code.licenseId);
    if (!license) return null;
    return { code: { id: code.id, licenseId: code.licenseId, consumedAt: code.consumedAt }, license: { ...license } };
  }

  async findById(id: string): Promise<LicenseRecord | null> {
    const license = this.licenses.get(id);
    return license ? { ...license } : null;
  }

  async list(): Promise<LicenseRecord[]> {
    return [...this.licenses.values()].map((l) => ({ ...l })).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async consumeCodeAndBind(input: { codeId: string; licenseId: string; fingerprint: string; at: Date }): Promise<BindOutcome> {
    const license = this.licenses.get(input.licenseId);
    if (!license || license.revokedAt) return 'conflict';
    if (license.boundFingerprint && license.boundFingerprint !== input.fingerprint) return 'conflict';

    const code = this.codes.get(input.codeId);
    if (!code || code.consumedAt) return 'raced';
    code.consumedAt = input.at;

    if (!license.boundFingerprint) {
      license.boundFingerprint = input.fingerprint;
      license.activatedAt = input.at;
    }
    return 'bound';
  }

  async recordHeartbeat(id: string, at: Date): Promise<void> {
    const license = this.licenses.get(id);
    if (license) license.lastHeartbeatAt = at;
  }

  async revoke(id: string, at: Date): Promise<LicenseRecord | null> {
    const license = this.licenses.get(id);
    if (!license) return null;
    if (!license.revokedAt) license.revokedAt = at;
    return { ...license };
  }

  async renew(id: string, input: { issuedAt: Date; expiresAt: Date }): Promise<LicenseRecord | null> {
    const license = this.licenses.get(id);
    if (!license || license.revokedAt) return null;
    license.issuedAt = input.issuedAt;
    license.expiresAt = input.expiresAt;
    return { ...license };
  }

  async rebind(id: string, codeHash: string): Promise<LicenseRecord | null> {
    const license = this.licenses.get(id);
    if (!license || license.revokedAt) return null;
    for (const [key, code] of this.codes) {
      if (code.licenseId === id && !code.consumedAt) this.codes.delete(key);
    }
    this.addCode(id, codeHash);
    license.boundFingerprint = null;
    license.activatedAt = null;
    return { ...license };
  }

  private addCode(licenseId: string, codeHash: string): void {
    const id = randomUUID();
    this.codes.set(id, { id, licenseId, codeHash, consumedAt: null });
  }
}
