import { generateKeyPairSync, sign } from 'node:crypto';
import { parseLicensePublicKey, verifyLicenseToken } from '../../license/licenseToken';
import { createTestKeys, makePayload, signTestToken } from './licenseFixtures';

describe('license token verification', () => {
  const keys = createTestKeys();
  const publicKey = parseLicensePublicKey(keys.publicKeyBase64);

  it('accepts a token signed with the matching private key', () => {
    const token = signTestToken(makePayload(), keys.privateKey);
    const result = verifyLicenseToken(token, publicKey);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.payload.licenseId).toBe('lic_test_001');
  });

  it('refuses a token whose payload was altered after signing', () => {
    const token = signTestToken(makePayload({ plan: 'basic' }), keys.privateKey);
    const [, signature] = token.split('.');
    const tampered = Buffer.from(JSON.stringify(makePayload({ plan: 'enterprise', expiresAt: '2040-01-01T00:00:00.000Z' })), 'utf8')
      .toString('base64url');
    expect(verifyLicenseToken(`${tampered}.${signature}`, publicKey)).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('refuses a token signed by a different key', () => {
    const attacker = createTestKeys();
    const token = signTestToken(makePayload(), attacker.privateKey);
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('refuses a truncated or padded signature', () => {
    const token = signTestToken(makePayload(), keys.privateKey);
    const [payload, signature] = token.split('.');
    expect(verifyLicenseToken(`${payload}.${signature.slice(0, -4)}`, publicKey)).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it.each([
    ['no separator', 'abcdef'],
    ['three parts', 'a.b.c'],
    ['non base64url characters', 'ab+/.cd=='],
    ['empty string', ''],
  ])('refuses a malformed token (%s)', (_label, token) => {
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('refuses a validly signed payload that is not JSON', () => {
    const payloadPart = Buffer.from('not json', 'utf8').toString('base64url');
    const signature = sign(null, Buffer.from(payloadPart, 'utf8'), keys.privateKey).toString('base64url');
    expect(verifyLicenseToken(`${payloadPart}.${signature}`, publicKey)).toEqual({ ok: false, reason: 'bad_payload' });
  });

  it('refuses a validly signed payload with an unknown version', () => {
    const token = signTestToken(makePayload({ v: 2 as unknown as 1 }), keys.privateKey);
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false, reason: 'bad_payload' });
  });

  it('refuses a validly signed payload with unexpected fields', () => {
    const token = signTestToken({ ...makePayload(), role: 'admin' }, keys.privateKey);
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false, reason: 'bad_payload' });
  });

  it('refuses a fingerprint that is not 64 lowercase hex characters', () => {
    const token = signTestToken(makePayload({ fingerprint: 'XYZ' }), keys.privateKey);
    expect(verifyLicenseToken(token, publicKey)).toEqual({ ok: false, reason: 'bad_payload' });
  });

  it('refuses every token when no public key is configured', () => {
    const token = signTestToken(makePayload(), keys.privateKey);
    expect(verifyLicenseToken(token, null)).toEqual({ ok: false, reason: 'no_public_key' });
  });
});

describe('parseLicensePublicKey', () => {
  it('accepts the raw 32-byte Ed25519 public key in base64', () => {
    const keys = createTestKeys();
    expect(parseLicensePublicKey(keys.publicKeyBase64)).not.toBeNull();
  });

  it('returns null for a missing value', () => {
    expect(parseLicensePublicKey(undefined)).toBeNull();
    expect(parseLicensePublicKey('')).toBeNull();
  });

  it('returns null for a key of the wrong length', () => {
    expect(parseLicensePublicKey(Buffer.alloc(31, 7).toString('base64'))).toBeNull();
    expect(parseLicensePublicKey(Buffer.alloc(33, 7).toString('base64'))).toBeNull();
  });

  it('returns null for a value that is not canonical base64', () => {
    const keys = createTestKeys();
    expect(parseLicensePublicKey(`${keys.publicKeyBase64}!`)).toBeNull();
  });

  it('does not accept a PEM block in place of the raw key', () => {
    const { publicKey } = generateKeyPairSync('ed25519');
    const pem = publicKey.export({ format: 'pem', type: 'spki' }).toString();
    expect(parseLicensePublicKey(pem)).toBeNull();
  });
});
