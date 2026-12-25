import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import type { LicensePayload } from '@open-tms/shared';

/**
 * Throwaway Ed25519 keys, generated at runtime for each test run. Nothing here is a real key, and
 * none is written to disk or to the repository.
 */
export interface TestKeys {
  privateKey: KeyObject;
  publicKey: KeyObject;
  publicKeyBase64: string;
}

export function createTestKeys(): TestKeys {
  const pair = generateKeyPairSync('ed25519');
  const spki = pair.publicKey.export({ format: 'der', type: 'spki' });
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    publicKeyBase64: spki.subarray(spki.length - 32).toString('base64'),
  };
}

/** Mirrors license-server/src/crypto/token.ts: the signature covers the encoded payload string. */
export function signTestToken(payload: unknown, privateKey: KeyObject): string {
  const payloadPart = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = sign(null, Buffer.from(payloadPart, 'utf8'), privateKey).toString('base64url');
  return `${payloadPart}.${signature}`;
}

export const TEST_FINGERPRINT = 'a'.repeat(64);
export const TEST_LICENSE_ID = 'lic_test_001';

export function makePayload(overrides: Partial<LicensePayload> = {}): LicensePayload {
  return {
    v: 1,
    licenseId: TEST_LICENSE_ID,
    customer: 'Client de test',
    plan: 'pro',
    features: ['tms'],
    fingerprint: TEST_FINGERPRINT,
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2027-01-01T00:00:00.000Z',
    graceDays: 14,
    ...overrides,
  };
}

export const DAY_MS = 24 * 60 * 60 * 1000;
