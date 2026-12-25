export interface LicenseRecord {
  id: string;
  customer: string;
  plan: string;
  features: string[];
  graceDays: number;
  issuedAt: Date;
  expiresAt: Date;
  boundFingerprint: string | null;
  activatedAt: Date | null;
  lastHeartbeatAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface ActivationCodeRecord {
  id: string;
  licenseId: string;
  consumedAt: Date | null;
}

export interface NewLicense {
  id: string;
  customer: string;
  plan: string;
  features: string[];
  graceDays: number;
  issuedAt: Date;
  expiresAt: Date;
  codeHash: string;
}

/**
 * bound: the code is now consumed and the licence is bound to the fingerprint (or already was, to the same one).
 * raced: another request consumed the code first. The caller re-reads and decides.
 * conflict: the licence is bound to another fingerprint or revoked. Nothing was consumed.
 */
export type BindOutcome = 'bound' | 'raced' | 'conflict';

export interface ILicenseRepository {
  create(input: NewLicense): Promise<LicenseRecord>;
  findByCodeHash(codeHash: string): Promise<{ code: ActivationCodeRecord; license: LicenseRecord } | null>;
  findById(id: string): Promise<LicenseRecord | null>;
  list(): Promise<LicenseRecord[]>;
  consumeCodeAndBind(input: {
    codeId: string;
    licenseId: string;
    fingerprint: string;
    at: Date;
  }): Promise<BindOutcome>;
  recordHeartbeat(id: string, at: Date): Promise<void>;
  revoke(id: string, at: Date): Promise<LicenseRecord | null>;
  renew(id: string, input: { issuedAt: Date; expiresAt: Date }): Promise<LicenseRecord | null>;
  rebind(id: string, codeHash: string): Promise<LicenseRecord | null>;
}
