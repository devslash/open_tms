import { createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import { LICENSE_TOKEN_VERSION, type LicensePayload } from '@open-tms/shared';

/**
 * Token format, verified by backend/src/license/licenseToken.ts:
 *
 *   base64url(JSON payload) + "." + base64url(Ed25519 signature over the ASCII bytes of that first part)
 *
 * The payload object is built field by field in buildPayload, so the same license always encodes to
 * the same bytes. A renewed or reissued licence changes issuedAt and therefore the token.
 */

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ED25519_SIGNATURE_BYTES = 64;

export type VerifyTokenResult =
  | { ok: true; payload: LicensePayload }
  | { ok: false };

const payloadSchema = z
  .object({
    v: z.literal(LICENSE_TOKEN_VERSION),
    licenseId: z.string().min(1).max(64),
    customer: z.string().min(1).max(200),
    plan: z.string().min(1).max(64),
    features: z.array(z.string().min(1).max(64)).max(100),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
    issuedAt: z.string(),
    expiresAt: z.string(),
    graceDays: z.number().int().min(0).max(365),
  })
  .strict();

export function signLicenseToken(payload: LicensePayload, privateKey: KeyObject): string {
  const payloadPart = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = sign(null, Buffer.from(payloadPart, 'utf8'), privateKey).toString('base64url');
  return `${payloadPart}.${signature}`;
}

export function verifyLicenseToken(token: string, publicKey: KeyObject): VerifyTokenResult {
  const parts = token.split('.');
  if (parts.length !== 2 || !BASE64URL.test(parts[0]) || !BASE64URL.test(parts[1])) return { ok: false };

  const [payloadPart, signaturePart] = parts;
  const signature = Buffer.from(signaturePart, 'base64url');
  if (signature.length !== ED25519_SIGNATURE_BYTES) return { ok: false };
  if (!verify(null, Buffer.from(payloadPart, 'utf8'), publicKey, signature)) return { ok: false };

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch {
    return { ok: false };
  }
  const parsed = payloadSchema.safeParse(decoded);
  return parsed.success ? { ok: true, payload: parsed.data } : { ok: false };
}

export function publicKeyFromPrivate(privateKey: KeyObject): KeyObject {
  return createPublicKey(privateKey);
}

export function buildPayload(input: {
  licenseId: string;
  customer: string;
  plan: string;
  features: string[];
  fingerprint: string;
  issuedAt: Date;
  expiresAt: Date;
  graceDays: number;
}): LicensePayload {
  return {
    v: LICENSE_TOKEN_VERSION,
    licenseId: input.licenseId,
    customer: input.customer,
    plan: input.plan,
    features: [...input.features],
    fingerprint: input.fingerprint,
    issuedAt: input.issuedAt.toISOString(),
    expiresAt: input.expiresAt.toISOString(),
    graceDays: input.graceDays,
  };
}
