import { createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { buildPayload, signLicenseToken, verifyLicenseToken } from '../crypto/token';
import type { LicensePayload } from '@open-tms/shared';

const FINGERPRINT = 'd'.repeat(64);

function payload(overrides: Partial<LicensePayload> = {}): LicensePayload {
  return {
    v: 1,
    licenseId: 'lic_1',
    customer: 'Transports Exemple',
    plan: 'pro',
    features: ['tms', 'edi'],
    fingerprint: FINGERPRINT,
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2027-01-01T00:00:00.000Z',
    graceDays: 14,
    ...overrides,
  };
}

describe('license token signing', () => {
  const pair = generateKeyPairSync('ed25519');
  const publicKey = createPublicKey(pair.privateKey);

  it('round-trips a payload through sign and verify', () => {
    const token = signLicenseToken(payload(), pair.privateKey);
    const result = verifyLicenseToken(token, publicKey);
    expect(result).toEqual({ ok: true, payload: payload() });
  });

  it('is deterministic: the same payload always produces the same token', () => {
    expect(signLicenseToken(payload(), pair.privateKey)).toBe(signLicenseToken(payload(), pair.privateKey));
  });

  it('changes the token when the licence is renewed (issuedAt moves)', () => {
    const before = signLicenseToken(payload(), pair.privateKey);
    const after = signLicenseToken(payload({ issuedAt: '2026-06-01T00:00:00.000Z' }), pair.privateKey);
    expect(after).not.toBe(before);
  });

  it('refuses a token whose payload was edited', () => {
    const token = signLicenseToken(payload(), pair.privateKey);
    const [, signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify(payload({ plan: 'enterprise' })), 'utf8').toString('base64url');
    expect(verifyLicenseToken(`${forged}.${signature}`, publicKey)).toEqual({ ok: false });
  });

  it('refuses a token signed by another key', () => {
    const other = generateKeyPairSync('ed25519');
    const token = signLicenseToken(payload(), other.privateKey);
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false });
  });

  it('refuses a signature over a different encoding of the same object', () => {
    const body = Buffer.from(JSON.stringify(payload()), 'utf8').toString('base64url');
    const spaced = Buffer.from(JSON.stringify(payload(), null, 2), 'utf8').toString('base64url');
    const signature = sign(null, Buffer.from(body, 'utf8'), pair.privateKey).toString('base64url');
    expect(verifyLicenseToken(`${body}.${signature}`, publicKey).ok).toBe(true);
    expect(verifyLicenseToken(`${spaced}.${signature}`, publicKey)).toEqual({ ok: false });
  });

  it.each([
    ['no dot', 'abc'],
    ['empty', ''],
    ['invalid characters', 'a+b.c/d'],
    ['extra part', 'a.b.c'],
  ])('refuses a malformed token (%s)', (_label, token) => {
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false });
  });

  it('refuses a validly signed payload with unexpected fields', () => {
    const extra = { ...payload(), role: 'admin' };
    const token = signLicenseToken(extra as unknown as LicensePayload, pair.privateKey);
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false });
  });

  it('builds the payload with a fixed field order and copies the features', () => {
    const features = ['tms'];
    const built = buildPayload({
      licenseId: 'lic_1',
      customer: 'A',
      plan: 'pro',
      features,
      fingerprint: FINGERPRINT,
      issuedAt: new Date('2026-01-01T00:00:00.000Z'),
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      graceDays: 14,
    });
    features.push('mutated');
    expect(Object.keys(built)).toEqual(['v', 'licenseId', 'customer', 'plan', 'features', 'fingerprint', 'issuedAt', 'expiresAt', 'graceDays']);
    expect(built.features).toEqual(['tms']);
  });
});
