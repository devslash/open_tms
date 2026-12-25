import { createPublicKey, verify, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import { LICENSE_TOKEN_VERSION, type LicensePayload } from '@open-tms/shared';

/**
 * Token format, produced by license-server/src/crypto/token.ts:
 *
 *   base64url(JSON payload) + "." + base64url(Ed25519 signature over the ASCII bytes of that first part)
 *
 * The signature covers the encoded string, not a re-serialised object, so no canonical JSON is needed.
 */

const SPKI_ED25519_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ED25519_SIGNATURE_BYTES = 64;

export type LicenseTokenFailure = 'no_public_key' | 'malformed' | 'bad_signature' | 'bad_payload';

export type LicenseTokenResult =
  | { ok: true; payload: LicensePayload }
  | { ok: false; reason: LicenseTokenFailure };

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'date invalide');

const licensePayloadSchema = z
  .object({
    v: z.literal(LICENSE_TOKEN_VERSION),
    licenseId: z.string().min(1).max(64),
    customer: z.string().min(1).max(200),
    plan: z.string().min(1).max(64),
    features: z.array(z.string().min(1).max(64)).max(100),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
    issuedAt: isoDate,
    expiresAt: isoDate,
    graceDays: z.number().int().min(0).max(365),
  })
  .strict();

/**
 * Parses the raw 32-byte Ed25519 public key (base64) shipped in LICENSE_PUBLIC_KEY.
 * Returns null for anything that is not exactly that, so a typo cannot become a weaker check.
 */
export function parseLicensePublicKey(rawBase64: string | undefined): KeyObject | null {
  if (!rawBase64) return null;
  const trimmed = rawBase64.trim();
  const raw = Buffer.from(trimmed, 'base64');
  if (raw.length !== 32 || raw.toString('base64') !== trimmed) return null;
  return createPublicKey({
    key: Buffer.concat([SPKI_ED25519_PREFIX, raw]),
    format: 'der',
    type: 'spki',
  });
}

export function verifyLicenseToken(token: string, publicKey: KeyObject | null): LicenseTokenResult {
  if (!publicKey) return { ok: false, reason: 'no_public_key' };

  const parts = token.split('.');
  if (parts.length !== 2 || !BASE64URL.test(parts[0]) || !BASE64URL.test(parts[1])) {
    return { ok: false, reason: 'malformed' };
  }

  const [payloadPart, signaturePart] = parts;
  const signature = Buffer.from(signaturePart, 'base64url');
  if (signature.length !== ED25519_SIGNATURE_BYTES) return { ok: false, reason: 'bad_signature' };

  if (!verify(null, Buffer.from(payloadPart, 'utf8'), publicKey, signature)) {
    return { ok: false, reason: 'bad_signature' };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'bad_payload' };
  }

  const parsed = licensePayloadSchema.safeParse(decoded);
  if (!parsed.success) return { ok: false, reason: 'bad_payload' };
  return { ok: true, payload: parsed.data };
}
