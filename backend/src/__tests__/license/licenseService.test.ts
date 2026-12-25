import type { LicenseHeartbeatStatus } from '@open-tms/shared';
import { LicenseService, type LicenseLogger } from '../../license/LicenseService';
import { computeFingerprint } from '../../license/licenseFingerprint';
import type { ILicenseServerClient, ActivationResponse, HeartbeatResponse } from '../../license/licenseServerClient';
import { parseLicensePublicKey } from '../../license/licenseToken';
import type { ILicenseStateRepository, LicenseStateRecord } from '../../repositories/LicenseStateRepository';
import { createTestKeys, DAY_MS, makePayload, signTestToken, TEST_LICENSE_ID } from './licenseFixtures';

const PUBLIC_URL = 'https://tms.example.com';
const INSTANCE_SECRET = Buffer.alloc(32, 5).toString('base64');
const NOW0 = Date.parse('2026-06-01T00:00:00.000Z');

class MemoryLicenseRepository implements ILicenseStateRepository {
  state: LicenseStateRecord | null = null;

  async get(): Promise<LicenseStateRecord | null> {
    return this.state ? { ...this.state } : null;
  }

  async ensure(instanceSecret: string): Promise<LicenseStateRecord> {
    if (!this.state) {
      this.state = { instanceSecret, token: null, licenseId: null, activatedAt: null, lastHeartbeatAt: null, heartbeatStatus: null };
    }
    return { ...this.state };
  }

  async saveActivation(input: { token: string; licenseId: string; at: Date }): Promise<void> {
    this.state = { ...this.requireState(), token: input.token, licenseId: input.licenseId, activatedAt: input.at, lastHeartbeatAt: input.at, heartbeatStatus: 'active' };
  }

  async recordHeartbeat(input: { status: LicenseHeartbeatStatus; at: Date; token: string | null }): Promise<void> {
    const current = this.requireState();
    this.state = { ...current, heartbeatStatus: input.status, lastHeartbeatAt: input.at, token: input.token ?? current.token };
  }

  private requireState(): LicenseStateRecord {
    if (!this.state) throw new Error('state not initialised');
    return this.state;
  }
}

class ScriptedClient implements ILicenseServerClient {
  activationResponse: ActivationResponse = { kind: 'unavailable' };
  heartbeatResponse: HeartbeatResponse = { kind: 'unavailable' };
  activations: Array<{ code: string; fingerprint: string }> = [];

  async activate(code: string, fingerprint: string): Promise<ActivationResponse> {
    this.activations.push({ code, fingerprint });
    return this.activationResponse;
  }

  async heartbeat(): Promise<HeartbeatResponse> {
    return this.heartbeatResponse;
  }
}

const silentLog: LicenseLogger = { info: () => undefined, warn: () => undefined, error: () => undefined };

function setup(options: { noClient?: boolean; now?: { value: number }; publicUrl?: string | null } = {}) {
  const keys = createTestKeys();
  const repository = new MemoryLicenseRepository();
  const client = new ScriptedClient();
  const clock = options.now ?? { value: NOW0 };
  const service = new LicenseService({
    repository,
    client: options.noClient ? null : client,
    publicKey: parseLicensePublicKey(keys.publicKeyBase64),
    publicUrl: options.publicUrl === undefined ? PUBLIC_URL : options.publicUrl,
    log: silentLog,
    clock: () => new Date(clock.value),
    randomBytes: () => Buffer.from(INSTANCE_SECRET, 'base64'),
    heartbeatIntervalMs: 12 * 60 * 60 * 1000,
    heartbeatRetryMs: 15 * 60 * 1000,
    checkIntervalMs: 60 * 1000,
  });
  const fingerprint = computeFingerprint(INSTANCE_SECRET, PUBLIC_URL);
  return { keys, repository, client, clock, service, fingerprint };
}

function tokenFor(keys: ReturnType<typeof createTestKeys>, fingerprint: string, overrides: Partial<ReturnType<typeof makePayload>> = {}) {
  return signTestToken(makePayload({ fingerprint, issuedAt: new Date(NOW0).toISOString(), expiresAt: new Date(NOW0 + 365 * DAY_MS).toISOString(), ...overrides }), keys.privateKey);
}

describe('LicenseService boot', () => {
  it('refuses mutations until the first check has run', () => {
    const { service } = setup();
    expect(service.current().allowsMutations).toBe(false);
    expect(service.current().status).toBe('missing');
  });

  it('creates the instance secret once and reports missing when no token is stored', async () => {
    const { service, repository } = setup();
    await service.start();
    service.stop();
    expect(repository.state?.instanceSecret).toBe(INSTANCE_SECRET);
    expect(service.current().status).toBe('missing');
  });

  it('keeps the instance secret when the state already exists', async () => {
    const { service, repository } = setup();
    repository.state = { instanceSecret: 'existing-secret', token: null, licenseId: null, activatedAt: null, lastHeartbeatAt: null, heartbeatStatus: null };
    await service.start();
    service.stop();
    expect(repository.state.instanceSecret).toBe('existing-secret');
  });

  it('fails closed when the state cannot be read at boot', async () => {
    const { service, repository } = setup();
    repository.ensure = async () => { throw new Error('db down'); };
    await service.start();
    service.stop();
    expect(service.current().allowsMutations).toBe(false);
  });

  it('refuses a stored token when PUBLIC_URL is not configured', async () => {
    const { service, repository, keys } = setup({ publicUrl: null });
    repository.state = {
      instanceSecret: INSTANCE_SECRET,
      token: tokenFor(keys, computeFingerprint(INSTANCE_SECRET, PUBLIC_URL)),
      licenseId: TEST_LICENSE_ID,
      activatedAt: new Date(NOW0),
      lastHeartbeatAt: new Date(NOW0),
      heartbeatStatus: 'active',
    };
    await service.start();
    service.stop();
    expect(service.current().allowsMutations).toBe(false);
    expect(service.current().message).toContain('PUBLIC_URL');
  });
});

describe('LicenseService activation', () => {
  it('reports not_configured when no license server URL is set', async () => {
    const { service } = setup({ noClient: true });
    await service.start();
    service.stop();
    expect(await service.activate('ABCD-EFGH-JKLM')).toEqual({ kind: 'not_configured', missing: 'LICENSE_SERVER_URL' });
  });

  it('maps a 404 from the licence server to invalid_code, without storing anything', async () => {
    const { service, client, repository } = setup();
    client.activationResponse = { kind: 'rejected', httpStatus: 404 };
    await service.start();
    service.stop();
    expect(await service.activate('ABCD-EFGH-JKLM')).toEqual({ kind: 'invalid_code' });
    expect(repository.state?.token).toBeNull();
  });

  it('maps a 409 from the licence server to conflict', async () => {
    const { service, client } = setup();
    client.activationResponse = { kind: 'rejected', httpStatus: 409 };
    await service.start();
    service.stop();
    expect(await service.activate('ABCD-EFGH-JKLM')).toEqual({ kind: 'conflict' });
  });

  it('reports unavailable when the licence server cannot be reached', async () => {
    const { service } = setup();
    await service.start();
    service.stop();
    expect(await service.activate('ABCD-EFGH-JKLM')).toEqual({ kind: 'unavailable' });
  });

  it('sends the computed fingerprint with the code', async () => {
    const { service, client, fingerprint } = setup();
    await service.start();
    service.stop();
    await service.activate('ABCD-EFGH-JKLM');
    expect(client.activations).toEqual([{ code: 'ABCD-EFGH-JKLM', fingerprint }]);
  });

  it('stores a verified token and allows mutations', async () => {
    const { service, client, repository, keys, fingerprint } = setup();
    client.activationResponse = { kind: 'ok', token: tokenFor(keys, fingerprint) };
    await service.start();
    service.stop();

    const outcome = await service.activate('ABCD-EFGH-JKLM');
    expect(outcome.kind).toBe('activated');
    expect(repository.state?.licenseId).toBe(TEST_LICENSE_ID);
    expect(service.current().allowsMutations).toBe(true);
  });

  it('refuses a token that is bound to another fingerprint and stores nothing', async () => {
    const { service, client, repository, keys } = setup();
    client.activationResponse = { kind: 'ok', token: tokenFor(keys, 'c'.repeat(64)) };
    await service.start();
    service.stop();

    expect(await service.activate('ABCD-EFGH-JKLM')).toEqual({ kind: 'unavailable' });
    expect(repository.state?.token).toBeNull();
  });

  it('refuses a token signed by a key the instance does not trust', async () => {
    const { service, client, fingerprint } = setup();
    const attacker = createTestKeys();
    client.activationResponse = { kind: 'ok', token: tokenFor(attacker, fingerprint) };
    await service.start();
    service.stop();

    expect(await service.activate('ABCD-EFGH-JKLM')).toEqual({ kind: 'unavailable' });
    expect(service.current().allowsMutations).toBe(false);
  });
});

describe('LicenseService heartbeat', () => {
  async function activated() {
    const env = setup();
    env.client.activationResponse = { kind: 'ok', token: tokenFor(env.keys, env.fingerprint) };
    await env.service.start();
    env.service.stop();
    await env.service.activate('ABCD-EFGH-JKLM');
    return env;
  }

  it('locks the instance when the server reports the licence revoked', async () => {
    const env = await activated();
    env.client.heartbeatResponse = { kind: 'ok', status: 'revoked', token: null };
    await env.service.heartbeat();
    expect(env.service.current().status).toBe('revoked');
    expect(env.service.current().allowsMutations).toBe(false);
  });

  it('does not lock on a network failure inside the grace period', async () => {
    const env = await activated();
    env.clock.value += 5 * DAY_MS;
    env.client.heartbeatResponse = { kind: 'unavailable' };
    await env.service.heartbeat();
    expect(env.service.current().allowsMutations).toBe(true);
  });

  it('locks once no heartbeat has succeeded for graceDays', async () => {
    const env = await activated();
    env.clock.value += 15 * DAY_MS;
    env.client.heartbeatResponse = { kind: 'unavailable' };
    await env.service.heartbeat();
    expect(env.service.current().status).toBe('heartbeat_overdue');
    expect(env.service.current().allowsMutations).toBe(false);
  });

  it('recovers when a later heartbeat succeeds', async () => {
    const env = await activated();
    env.clock.value += 15 * DAY_MS;
    env.client.heartbeatResponse = { kind: 'unavailable' };
    await env.service.heartbeat();
    env.client.heartbeatResponse = { kind: 'ok', status: 'active', token: null };
    await env.service.heartbeat();
    expect(env.service.current().allowsMutations).toBe(true);
  });

  it('takes a renewed token that verifies and names the same licence and instance', async () => {
    const env = await activated();
    const renewed = tokenFor(env.keys, env.fingerprint, { expiresAt: new Date(NOW0 + 730 * DAY_MS).toISOString() });
    env.client.heartbeatResponse = { kind: 'ok', status: 'active', token: renewed };
    await env.service.heartbeat();
    expect(env.repository.state?.token).toBe(renewed);
    expect(env.service.current().expiresAt).toBe(new Date(NOW0 + 730 * DAY_MS).toISOString());
  });

  it('ignores a renewed token for another licence', async () => {
    const env = await activated();
    const foreign = tokenFor(env.keys, env.fingerprint, { licenseId: 'lic_other' });
    env.client.heartbeatResponse = { kind: 'ok', status: 'active', token: foreign };
    await env.service.heartbeat();
    expect(env.repository.state?.token).not.toBe(foreign);
  });

  it('ignores a renewed token that does not verify', async () => {
    const env = await activated();
    const previous = env.repository.state?.token;
    env.client.heartbeatResponse = { kind: 'ok', status: 'active', token: 'not.a-token' };
    await env.service.heartbeat();
    expect(env.repository.state?.token).toBe(previous);
  });

  it('records the heartbeat timestamp on success', async () => {
    const env = await activated();
    env.clock.value += 2 * DAY_MS;
    env.client.heartbeatResponse = { kind: 'ok', status: 'active', token: null };
    await env.service.heartbeat();
    expect(env.repository.state?.lastHeartbeatAt?.getTime()).toBe(NOW0 + 2 * DAY_MS);
  });

  it('refuses after the token expiry grace, even with a recent heartbeat', async () => {
    const env = await activated();
    env.clock.value = NOW0 + 365 * DAY_MS + 15 * DAY_MS;
    env.client.heartbeatResponse = { kind: 'ok', status: 'expired', token: null };
    await env.service.heartbeat();
    expect(env.service.current().status).toBe('expired');
  });
});
