import { createPublicKey, type KeyObject } from 'node:crypto';
import type { LicenseHeartbeatStatus } from '@open-tms/shared';
import { verifyLicenseToken } from '../crypto/token.js';
import type { ILicenseRepository } from '../repositories/LicenseRepository.js';
import { issueToken } from './issueToken.js';

export type HeartbeatResult =
  | { kind: 'invalid_token' }
  | { kind: 'ok'; status: LicenseHeartbeatStatus; token: string | null; expiresAt: string | null };

/**
 * Answers an instance's periodic check. A licence that is unknown, revoked or bound to another
 * fingerprint reports `revoked`, so the instance locks at its next check. The token comes back on
 * every answer: when the licence was renewed, the instance picks up the new expiry from it.
 */
export class HeartbeatService {
  private readonly publicKey: KeyObject;

  constructor(
    private readonly repository: ILicenseRepository,
    private readonly privateKey: KeyObject,
    private readonly clock: () => Date = () => new Date(),
  ) {
    this.publicKey = createPublicKey(privateKey);
  }

  async heartbeat(token: string): Promise<HeartbeatResult> {
    const verified = verifyLicenseToken(token, this.publicKey);
    if (!verified.ok) return { kind: 'invalid_token' };

    const license = await this.repository.findById(verified.payload.licenseId);
    if (!license || license.revokedAt || license.boundFingerprint !== verified.payload.fingerprint) {
      return { kind: 'ok', status: 'revoked', token: null, expiresAt: null };
    }

    const at = this.clock();
    await this.repository.recordHeartbeat(license.id, at);
    const status: LicenseHeartbeatStatus = at.getTime() > license.expiresAt.getTime() ? 'expired' : 'active';
    return {
      kind: 'ok',
      status,
      token: issueToken(license, verified.payload.fingerprint, this.privateKey),
      expiresAt: license.expiresAt.toISOString(),
    };
  }
}
