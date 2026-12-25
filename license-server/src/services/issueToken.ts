import type { KeyObject } from 'node:crypto';
import { buildPayload, signLicenseToken } from '../crypto/token.js';
import type { LicenseRecord } from '../repositories/LicenseRepository.js';

/**
 * Signs the token for a bound licence. Deterministic for an unchanged licence record, so repeated
 * activations with the same code return byte-identical tokens.
 */
export function issueToken(license: LicenseRecord, fingerprint: string, privateKey: KeyObject): string {
  return signLicenseToken(
    buildPayload({
      licenseId: license.id,
      customer: license.customer,
      plan: license.plan,
      features: license.features,
      fingerprint,
      issuedAt: license.issuedAt,
      expiresAt: license.expiresAt,
      graceDays: license.graceDays,
    }),
    privateKey,
  );
}
