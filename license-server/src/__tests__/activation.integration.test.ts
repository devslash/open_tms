import { createPublicKey, generateKeyPairSync, type KeyObject } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../app';
import { buildPayload, signLicenseToken, verifyLicenseToken } from '../crypto/token';
import { LicenseAdminService } from '../services/LicenseAdminService';
import { MemoryLicenseRepository } from './support/MemoryLicenseRepository';

const FP_A = 'a1'.repeat(32);
const FP_B = 'b2'.repeat(32);
const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse('2026-03-01T00:00:00.000Z');

interface Harness {
  app: FastifyInstance;
  admin: LicenseAdminService;
  repo: MemoryLicenseRepository;
  privateKey: KeyObject;
  publicKey: KeyObject;
  clock: { now: number };
}

async function harness(): Promise<Harness> {
  const pair = generateKeyPairSync('ed25519');
  const repo = new MemoryLicenseRepository();
  const clock = { now: START };
  const now = () => new Date(clock.now);
  const app = await buildServer({ repository: repo, privateKey: pair.privateKey, logger: false, clock: now });
  return {
    app,
    admin: new LicenseAdminService(repo, now),
    repo,
    privateKey: pair.privateKey,
    publicKey: createPublicKey(pair.privateKey),
    clock,
  };
}

async function createLicense(h: Harness, months = 12) {
  return h.admin.createLicense({ customer: 'Transports Exemple', plan: 'pro', features: ['tms'], months, graceDays: 14 });
}

async function activate(h: Harness, code: string, fingerprint: string) {
  return h.app.inject({ method: 'POST', url: '/v1/activate', payload: { code, fingerprint } });
}

async function heartbeat(h: Harness, token: string) {
  return h.app.inject({ method: 'POST', url: '/v1/heartbeat', payload: { token } });
}

describe('license server: activation', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await harness();
  });
  afterEach(async () => {
    await h.app.close();
  });

  it('activates a code and returns a token that verifies with the public key', async () => {
    const { license, activationCode } = await createLicense(h);
    const res = await activate(h, activationCode, FP_A);
    expect(res.statusCode).toBe(200);

    const verified = verifyLicenseToken(res.json().data.token, h.publicKey);
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.payload.licenseId).toBe(license.id);
      expect(verified.payload.fingerprint).toBe(FP_A);
      expect(verified.payload.graceDays).toBe(14);
    }
  });

  it('consumes the code on first use: a second use from another installation is a conflict', async () => {
    const { activationCode } = await createLicense(h);
    await activate(h, activationCode, FP_A);
    const res = await activate(h, activationCode, FP_B);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ data: null, error: 'Ce code est déjà lié à une autre installation.' });
    expect(res.json().data).toBeNull();
  });

  it('is idempotent for the same fingerprint: the same code returns the same token', async () => {
    const { activationCode } = await createLicense(h);
    const first = await activate(h, activationCode, FP_A);
    const second = await activate(h, activationCode, FP_A);
    expect(second.statusCode).toBe(200);
    expect(second.json().data.token).toBe(first.json().data.token);
  });

  it('a refused attempt from another installation does not disturb the bound one', async () => {
    const { activationCode } = await createLicense(h);
    await activate(h, activationCode, FP_A);
    await activate(h, activationCode, FP_B);
    const res = await activate(h, activationCode, FP_A);
    expect(res.statusCode).toBe(200);
  });

  it('accepts the code typed in lowercase with spaces', async () => {
    const { activationCode } = await createLicense(h);
    const typed = ` ${activationCode.toLowerCase().replace(/-/g, ' ')} `;
    const res = await activate(h, typed, FP_A);
    expect(res.statusCode).toBe(200);
  });

  it('refuses an unknown code with the generic 404', async () => {
    await createLicense(h);
    const res = await activate(h, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ', FP_A);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ data: null, error: "Code d'activation invalide." });
  });

  it('refuses a code of a revoked licence with exactly the same response as an unknown code', async () => {
    const { license, activationCode } = await createLicense(h);
    await h.admin.revoke(license.id);
    const revoked = await activate(h, activationCode, FP_A);
    const unknown = await activate(h, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ', FP_A);
    expect(revoked.statusCode).toBe(unknown.statusCode);
    expect(revoked.json()).toEqual(unknown.json());
  });

  it('rejects a fingerprint that is not 64 hex characters', async () => {
    const { activationCode } = await createLicense(h);
    const res = await activate(h, activationCode, 'not-a-fingerprint');
    expect(res.statusCode).toBe(400);
  });

  it('ignores unexpected body fields: they never reach the licence logic', async () => {
    const { license, activationCode } = await createLicense(h);
    const res = await h.app.inject({
      method: 'POST',
      url: '/v1/activate',
      payload: { code: activationCode, fingerprint: FP_A, plan: 'enterprise' },
    });
    expect(res.statusCode).toBe(200);
    const verified = verifyLicenseToken(res.json().data.token, h.publicKey);
    expect(verified.ok && verified.payload.licenseId).toBe(license.id);
    expect(verified.ok && verified.payload.plan).toBe('pro');
  });

  it('keeps the activation code out of the stored state: only its hash is kept', async () => {
    const { activationCode } = await createLicense(h);
    const stored = JSON.stringify([...h.repo.codes.values()]);
    expect(stored).not.toContain(activationCode.replace(/-/g, ''));
    expect(stored).not.toContain(activationCode);
  });
});

describe('license server: heartbeat', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await harness();
  });
  afterEach(async () => {
    await h.app.close();
  });

  async function activated() {
    const created = await createLicense(h);
    const res = await activate(h, created.activationCode, FP_A);
    return { ...created, token: res.json().data.token as string };
  }

  it('reports active and returns the current token for a bound licence', async () => {
    const { token } = await activated();
    const res = await heartbeat(h, token);
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('active');
    expect(res.json().data.token).toBe(token);
  });

  it('records the heartbeat time on the licence', async () => {
    const { license, token } = await activated();
    h.clock.now += DAY;
    await heartbeat(h, token);
    const stored = await h.repo.findById(license.id);
    expect(stored?.lastHeartbeatAt?.getTime()).toBe(START + DAY);
  });

  it('takes a revocation effect on the next heartbeat', async () => {
    const { license, token } = await activated();
    expect((await heartbeat(h, token)).json().data.status).toBe('active');

    await h.admin.revoke(license.id);
    const res = await heartbeat(h, token);
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({ status: 'revoked', token: null, expiresAt: null });
  });

  it('reports revoked once the licence has been rebound to another installation', async () => {
    const { license, token } = await activated();
    await h.admin.rebind(license.id);
    const res = await heartbeat(h, token);
    expect(res.json().data.status).toBe('revoked');
  });

  it('reports expired after the expiry date, still returning the token', async () => {
    const { token } = await activated();
    h.clock.now += 365 * DAY + DAY;
    const res = await heartbeat(h, token);
    expect(res.json().data.status).toBe('expired');
    expect(res.json().data.token).toBe(token);
  });

  it('delivers a renewed expiry through the token returned by the next heartbeat', async () => {
    const { license, token } = await activated();
    h.clock.now += 300 * DAY;
    await h.admin.renew(license.id, 12);
    const res = await heartbeat(h, token);
    const renewed = res.json().data.token as string;
    expect(renewed).not.toBe(token);
    const verified = verifyLicenseToken(renewed, h.publicKey);
    expect(verified.ok && verified.payload.expiresAt > new Date(START + 365 * DAY).toISOString()).toBe(true);
  });

  it('refuses a token this server did not sign with 403', async () => {
    const other = generateKeyPairSync('ed25519');
    const { license } = await createLicense(h);
    const forged = signLicenseToken(buildPayload({
      licenseId: license.id,
      customer: 'x',
      plan: 'pro',
      features: [],
      fingerprint: FP_A,
      issuedAt: new Date(START),
      expiresAt: new Date(START + DAY),
      graceDays: 14,
    }), other.privateKey);
    const res = await heartbeat(h, forged);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ data: null, error: 'Jeton de licence invalide.' });
  });

  it('reports revoked for a correctly signed token naming an unknown licence', async () => {
    const token = signLicenseToken(buildPayload({
      licenseId: 'lic_does_not_exist',
      customer: 'x',
      plan: 'pro',
      features: [],
      fingerprint: FP_A,
      issuedAt: new Date(START),
      expiresAt: new Date(START + DAY),
      graceDays: 14,
    }), h.privateKey);
    const res = await heartbeat(h, token);
    expect(res.json().data.status).toBe('revoked');
  });
});

describe('license server: edge protections', () => {
  it('rate limits activation attempts per address', async () => {
    const h = await harness();
    try {
      let last = 0;
      for (let i = 0; i < 11; i++) {
        last = (await activate(h, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ', FP_A)).statusCode;
      }
      expect(last).toBe(429);
    } finally {
      await h.app.close();
    }
  });

  it('sets security headers on every response', async () => {
    const h = await harness();
    try {
      const res = await h.app.inject({ method: 'GET', url: '/health' });
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
    } finally {
      await h.app.close();
    }
  });

  it('does not reveal internal detail for an unknown route', async () => {
    const h = await harness();
    try {
      const res = await h.app.inject({ method: 'GET', url: '/nope' });
      expect(res.statusCode).toBe(404);
    } finally {
      await h.app.close();
    }
  });
});
