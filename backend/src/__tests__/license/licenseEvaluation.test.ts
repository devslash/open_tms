import { LICENSE_ERROR_CODES } from '@open-tms/shared';
import { computeFingerprint } from '../../license/licenseFingerprint';
import { evaluateLicense, type LicenseEvaluationInput } from '../../license/licenseEvaluation';
import { parseLicensePublicKey } from '../../license/licenseToken';
import { createTestKeys, DAY_MS, makePayload, signTestToken, TEST_FINGERPRINT } from './licenseFixtures';

const keys = createTestKeys();
const publicKey = parseLicensePublicKey(keys.publicKeyBase64);
const ISSUED = Date.parse('2026-01-01T00:00:00.000Z');
const EXPIRES = Date.parse('2027-01-01T00:00:00.000Z');

function input(overrides: Partial<LicenseEvaluationInput> = {}): LicenseEvaluationInput {
  return {
    token: signTestToken(makePayload(), keys.privateKey),
    publicKey,
    fingerprint: TEST_FINGERPRINT,
    now: new Date(EXPIRES - 30 * DAY_MS),
    revoked: false,
    lastHeartbeatAt: new Date(EXPIRES - 31 * DAY_MS),
    ...overrides,
  };
}

describe('evaluateLicense', () => {
  it('allows mutations for a valid, bound, unexpired token with a recent heartbeat', () => {
    const result = evaluateLicense(input());
    expect(result.status).toBe('ok');
    expect(result.allowsMutations).toBe(true);
    expect(result.errorCode).toBeNull();
    expect(result.plan).toBe('pro');
  });

  it('refuses when no token is stored', () => {
    const result = evaluateLicense(input({ token: null }));
    expect(result.status).toBe('missing');
    expect(result.allowsMutations).toBe(false);
    expect(result.errorCode).toBe(LICENSE_ERROR_CODES.missing);
  });

  it('refuses a stored token that does not verify', () => {
    const result = evaluateLicense(input({ token: 'garbage.token' }));
    expect(result.status).toBe('invalid');
    expect(result.allowsMutations).toBe(false);
    expect(result.errorCode).toBe(LICENSE_ERROR_CODES.invalid);
  });

  it('refuses a token signed by another key', () => {
    const other = createTestKeys();
    const result = evaluateLicense(input({ token: signTestToken(makePayload(), other.privateKey) }));
    expect(result.status).toBe('invalid');
  });

  it('refuses a token bound to another fingerprint', () => {
    const other = 'b'.repeat(64);
    const result = evaluateLicense(input({ token: signTestToken(makePayload({ fingerprint: other }), keys.privateKey) }));
    expect(result.status).toBe('fingerprint_mismatch');
    expect(result.allowsMutations).toBe(false);
    expect(result.errorCode).toBe(LICENSE_ERROR_CODES.fingerprintMismatch);
  });

  it('refuses when PUBLIC_URL is unset, because the fingerprint cannot be recomputed', () => {
    const result = evaluateLicense(input({ fingerprint: null }));
    expect(result.status).toBe('invalid');
    expect(result.message).toContain('PUBLIC_URL');
  });

  it('refuses a revoked licence even if the token is otherwise valid', () => {
    const result = evaluateLicense(input({ revoked: true }));
    expect(result.status).toBe('revoked');
    expect(result.allowsMutations).toBe(false);
    expect(result.errorCode).toBe(LICENSE_ERROR_CODES.revoked);
  });

  it('keeps mutations open during the grace period after expiry', () => {
    const result = evaluateLicense(input({
      now: new Date(EXPIRES + 5 * DAY_MS),
      lastHeartbeatAt: new Date(EXPIRES),
    }));
    expect(result.status).toBe('grace');
    expect(result.allowsMutations).toBe(true);
    expect(result.graceEndsAt).toBe(new Date(EXPIRES + 14 * DAY_MS).toISOString());
  });

  it('refuses once the grace period after expiry has ended', () => {
    const result = evaluateLicense(input({
      now: new Date(EXPIRES + 15 * DAY_MS),
      lastHeartbeatAt: new Date(EXPIRES + 14 * DAY_MS),
    }));
    expect(result.status).toBe('expired');
    expect(result.allowsMutations).toBe(false);
    expect(result.errorCode).toBe(LICENSE_ERROR_CODES.expired);
  });

  it('keeps mutations open at the exact end of the grace period', () => {
    const result = evaluateLicense(input({
      now: new Date(EXPIRES + 14 * DAY_MS),
      lastHeartbeatAt: new Date(EXPIRES),
    }));
    expect(result.allowsMutations).toBe(true);
  });

  it('refuses when no heartbeat has succeeded for longer than graceDays', () => {
    const lastHeartbeatAt = new Date(EXPIRES - 60 * DAY_MS);
    const result = evaluateLicense(input({
      now: new Date(lastHeartbeatAt.getTime() + 15 * DAY_MS),
      lastHeartbeatAt,
    }));
    expect(result.status).toBe('heartbeat_overdue');
    expect(result.allowsMutations).toBe(false);
    expect(result.errorCode).toBe(LICENSE_ERROR_CODES.heartbeatOverdue);
  });

  it('does not lock during the graceDays after the last successful heartbeat', () => {
    const lastHeartbeatAt = new Date(EXPIRES - 60 * DAY_MS);
    const result = evaluateLicense(input({
      now: new Date(lastHeartbeatAt.getTime() + 13 * DAY_MS),
      lastHeartbeatAt,
    }));
    expect(result.allowsMutations).toBe(true);
  });

  it('treats a missing heartbeat timestamp on a stored token as overdue', () => {
    const result = evaluateLicense(input({ lastHeartbeatAt: null }));
    expect(result.status).toBe('heartbeat_overdue');
  });

  it('applies the expiry grace only to the token, not to the heartbeat window', () => {
    const result = evaluateLicense(input({
      now: new Date(EXPIRES + 10 * DAY_MS),
      lastHeartbeatAt: new Date(EXPIRES - 40 * DAY_MS),
    }));
    expect(result.status).toBe('heartbeat_overdue');
  });

  it('uses graceDays from the signed payload, not from the environment', () => {
    const token = signTestToken(makePayload({ graceDays: 0 }), keys.privateKey);
    const result = evaluateLicense(input({
      token,
      now: new Date(EXPIRES + 1 * DAY_MS),
      lastHeartbeatAt: new Date(EXPIRES),
    }));
    expect(result.status).toBe('expired');
  });
});

describe('computeFingerprint', () => {
  const secret = Buffer.alloc(32, 9).toString('base64');

  it('is a 64-character lowercase hex SHA-256 digest', () => {
    expect(computeFingerprint(secret, 'https://tms.example.com')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is stable for the same secret and host', () => {
    expect(computeFingerprint(secret, 'https://tms.example.com/app'))
      .toBe(computeFingerprint(secret, 'https://tms.example.com'));
  });

  it('changes when the host changes', () => {
    expect(computeFingerprint(secret, 'https://tms.example.com'))
      .not.toBe(computeFingerprint(secret, 'https://other.example.com'));
  });

  it('changes when the instance secret changes', () => {
    const other = Buffer.alloc(32, 1).toString('base64');
    expect(computeFingerprint(secret, 'https://tms.example.com'))
      .not.toBe(computeFingerprint(other, 'https://tms.example.com'));
  });

  it('lowercases the host, so a case difference in the env var does not break activation', () => {
    expect(computeFingerprint(secret, 'https://TMS.example.com'))
      .toBe(computeFingerprint(secret, 'https://tms.example.com'));
  });
});
