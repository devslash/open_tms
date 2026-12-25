import type { KeyObject } from 'node:crypto';
import { hashActivationCode } from '../crypto/activationCode.js';
import type { ILicenseRepository } from '../repositories/LicenseRepository.js';
import { issueToken } from './issueToken.js';

export type ActivationResult =
  | { kind: 'activated'; token: string }
  /** Unknown code or revoked licence. The same answer for both, so codes cannot be enumerated. */
  | { kind: 'invalid' }
  /** The licence is bound to a different installation. */
  | { kind: 'conflict' };

/**
 * One-time activation. The first request with a code consumes it and binds the licence to the
 * fingerprint. A later request with the same code and the same fingerprint gets the same token
 * back (idempotent, so a retried request after a dropped response still works). Any other
 * fingerprint gets a conflict, and the code is never consumed by a refused request.
 */
export class ActivationService {
  constructor(
    private readonly repository: ILicenseRepository,
    private readonly privateKey: KeyObject,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async activate(code: string, fingerprint: string): Promise<ActivationResult> {
    const found = await this.repository.findByCodeHash(hashActivationCode(code));
    if (!found || found.license.revokedAt) return { kind: 'invalid' };

    if (!found.code.consumedAt) {
      const outcome = await this.repository.consumeCodeAndBind({
        codeId: found.code.id,
        licenseId: found.license.id,
        fingerprint,
        at: this.clock(),
      });
      if (outcome === 'conflict') return { kind: 'conflict' };
    }

    const license = await this.repository.findById(found.license.id);
    if (!license || license.revokedAt) return { kind: 'invalid' };
    if (license.boundFingerprint !== fingerprint) return { kind: 'conflict' };
    return { kind: 'activated', token: issueToken(license, fingerprint, this.privateKey) };
  }
}
