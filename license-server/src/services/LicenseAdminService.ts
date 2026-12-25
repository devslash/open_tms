import { randomUUID } from 'node:crypto';
import { generateActivationCode, hashActivationCode } from '../crypto/activationCode.js';
import type { ILicenseRepository, LicenseRecord } from '../repositories/LicenseRepository.js';

export interface CreateLicenseInput {
  customer: string;
  plan: string;
  features: string[];
  months: number;
  graceDays: number;
}

export interface CreatedLicense {
  license: LicenseRecord;
  /** Shown once, at creation. Only its hash is stored. */
  activationCode: string;
}

/**
 * Operations behind the admin CLI. Runs on the license server host with database access only:
 * none of these needs the signing key, because tokens are signed when an instance asks for them.
 */
export class LicenseAdminService {
  constructor(
    private readonly repository: ILicenseRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async createLicense(input: CreateLicenseInput): Promise<CreatedLicense> {
    const now = this.clock();
    const activationCode = generateActivationCode();
    const license = await this.repository.create({
      id: randomUUID(),
      customer: input.customer,
      plan: input.plan,
      features: input.features,
      graceDays: input.graceDays,
      issuedAt: now,
      expiresAt: addMonths(now, input.months),
      codeHash: hashActivationCode(activationCode),
    });
    return { license, activationCode };
  }

  list(): Promise<LicenseRecord[]> {
    return this.repository.list();
  }

  revoke(id: string): Promise<LicenseRecord | null> {
    return this.repository.revoke(id, this.clock());
  }

  /**
   * Extends from the later of now and the current expiry. issuedAt moves to now, so the token
   * changes and the next heartbeat carries the new expiry to the instance.
   */
  async renew(id: string, months: number): Promise<LicenseRecord | null> {
    const license = await this.repository.findById(id);
    if (!license) return null;
    const now = this.clock();
    const base = license.expiresAt.getTime() > now.getTime() ? license.expiresAt : now;
    return this.repository.renew(id, { issuedAt: now, expiresAt: addMonths(base, months) });
  }

  /** Unbinds the licence and issues a new code. For a reinstall or a domain change. */
  async rebind(id: string): Promise<{ license: LicenseRecord; activationCode: string } | null> {
    const activationCode = generateActivationCode();
    const license = await this.repository.rebind(id, hashActivationCode(activationCode));
    return license ? { license, activationCode } : null;
  }
}

export function addMonths(from: Date, months: number): Date {
  const result = new Date(from.getTime());
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}
