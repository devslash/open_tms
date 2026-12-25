/**
 * License contract shared by the license server (signs tokens) and the backend (verifies them).
 *
 * Types and constants only. This package also ships to the browser, so no Node built-ins here:
 * the signing and verification code lives in license-server/ and backend/src/license/.
 */

export const LICENSE_TOKEN_VERSION = 1 as const;

export interface LicensePayload {
  v: typeof LICENSE_TOKEN_VERSION;
  licenseId: string;
  customer: string;
  plan: string;
  features: string[];
  /** SHA-256 hex of the instance secret combined with the PUBLIC_URL host. */
  fingerprint: string;
  issuedAt: string;
  expiresAt: string;
  graceDays: number;
}

export type LicenseHeartbeatStatus = 'active' | 'expired' | 'revoked';

export type LicenseStatus =
  | 'ok'
  | 'grace'
  | 'missing'
  | 'invalid'
  | 'fingerprint_mismatch'
  | 'revoked'
  | 'expired'
  | 'heartbeat_overdue';

/** Stable codes returned with a refused mutation, so the frontend can branch on them. */
export const LICENSE_ERROR_CODES = {
  missing: 'LICENSE_MISSING',
  invalid: 'LICENSE_INVALID',
  fingerprintMismatch: 'LICENSE_FINGERPRINT_MISMATCH',
  revoked: 'LICENSE_REVOKED',
  expired: 'LICENSE_EXPIRED',
  heartbeatOverdue: 'LICENSE_HEARTBEAT_OVERDUE',
} as const;

export type LicenseErrorCode = (typeof LICENSE_ERROR_CODES)[keyof typeof LICENSE_ERROR_CODES];
