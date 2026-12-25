import type { KeyObject } from 'node:crypto';
import { randomBytes as nodeRandomBytes } from 'node:crypto';
import type { ILicenseStateRepository } from '../repositories/LicenseStateRepository.js';
import { computeFingerprint, generateInstanceSecret } from './licenseFingerprint.js';
import { evaluateLicense, NOT_YET_CHECKED, type LicenseEvaluation } from './licenseEvaluation.js';
import type { ILicenseServerClient } from './licenseServerClient.js';
import { verifyLicenseToken } from './licenseToken.js';

export interface LicenseLogger {
  info(data: object, message: string): void;
  warn(data: object, message: string): void;
  error(data: object, message: string): void;
}

export type ActivationOutcome =
  | { kind: 'activated'; evaluation: LicenseEvaluation }
  | { kind: 'invalid_code' }
  | { kind: 'conflict' }
  | { kind: 'unavailable' }
  | { kind: 'not_configured'; missing: 'LICENSE_SERVER_URL' | 'LICENSE_PUBLIC_KEY' | 'PUBLIC_URL' };

export interface LicenseServiceOptions {
  repository: ILicenseStateRepository;
  client: ILicenseServerClient | null;
  publicKey: KeyObject | null;
  publicUrl: string | null;
  log: LicenseLogger;
  clock?: () => Date;
  randomBytes?: (size: number) => Buffer;
  heartbeatIntervalMs?: number;
  heartbeatRetryMs?: number;
  checkIntervalMs?: number;
}

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/**
 * Owns this instance's licence: the stored token, the cached evaluation the request gate reads,
 * and the periodic offline check plus heartbeat.
 *
 * Requests never touch the database for the licence. The gate reads `current()`, which the
 * check loop refreshes every minute, so a revocation lands at the next heartbeat and an expiry
 * lands at the next check.
 */
export class LicenseService {
  private evaluation: LicenseEvaluation = NOT_YET_CHECKED;
  private fingerprint: string | null = null;
  private timer: NodeJS.Timeout | null = null;
  private nextHeartbeatAt = 0;

  private readonly clock: () => Date;
  private readonly randomBytes: (size: number) => Buffer;
  private readonly heartbeatIntervalMs: number;
  private readonly heartbeatRetryMs: number;
  private readonly checkIntervalMs: number;

  constructor(private readonly options: LicenseServiceOptions) {
    this.clock = options.clock ?? (() => new Date());
    this.randomBytes = options.randomBytes ?? nodeRandomBytes;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 12 * HOUR_MS;
    this.heartbeatRetryMs = options.heartbeatRetryMs ?? 15 * MINUTE_MS;
    this.checkIntervalMs = options.checkIntervalMs ?? MINUTE_MS;
  }

  /**
   * Called once at boot, before the server listens. A failure to read the state leaves the
   * evaluation at "not yet checked", which refuses mutations: the gate fails closed.
   */
  async start(): Promise<void> {
    try {
      const state = await this.options.repository.ensure(generateInstanceSecret(this.randomBytes));
      this.fingerprint = this.options.publicUrl
        ? computeFingerprint(state.instanceSecret, this.options.publicUrl)
        : null;
      if (!this.options.publicUrl) {
        this.options.log.warn({}, 'PUBLIC_URL non défini : la licence ne peut pas être vérifiée');
      }
      await this.refresh();
    } catch (err) {
      this.options.log.error({ errorName: (err as Error).name }, 'Lecture de l\'état de licence impossible');
    }

    this.timer = setInterval(() => void this.tick(), this.checkIntervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  current(): LicenseEvaluation {
    return this.evaluation;
  }

  async refresh(): Promise<LicenseEvaluation> {
    const state = await this.options.repository.get();
    this.evaluation = evaluateLicense({
      token: state?.token ?? null,
      publicKey: this.options.publicKey,
      fingerprint: this.fingerprint,
      now: this.clock(),
      revoked: state?.heartbeatStatus === 'revoked',
      lastHeartbeatAt: state?.lastHeartbeatAt ?? null,
    });
    return this.evaluation;
  }

  async activate(code: string): Promise<ActivationOutcome> {
    const { client, publicKey, log } = this.options;
    if (!client) return { kind: 'not_configured', missing: 'LICENSE_SERVER_URL' };
    if (!publicKey) return { kind: 'not_configured', missing: 'LICENSE_PUBLIC_KEY' };
    if (!this.fingerprint) return { kind: 'not_configured', missing: 'PUBLIC_URL' };

    const response = await client.activate(code, this.fingerprint);
    if (response.kind === 'unavailable') return { kind: 'unavailable' };
    if (response.kind === 'rejected') {
      if (response.httpStatus === 404) return { kind: 'invalid_code' };
      if (response.httpStatus === 409) return { kind: 'conflict' };
      log.warn({ httpStatus: response.httpStatus }, 'Activation de licence refusée par le serveur');
      return { kind: 'unavailable' };
    }

    const verified = verifyLicenseToken(response.token, publicKey);
    if (!verified.ok || verified.payload.fingerprint !== this.fingerprint) {
      log.error({ reason: verified.ok ? 'fingerprint' : verified.reason }, 'Jeton de licence rejeté à l\'activation');
      return { kind: 'unavailable' };
    }

    await this.options.repository.saveActivation({
      token: response.token,
      licenseId: verified.payload.licenseId,
      at: this.clock(),
    });
    this.nextHeartbeatAt = this.clock().getTime() + this.heartbeatIntervalMs;
    log.info({ licenseId: verified.payload.licenseId }, 'Licence activée');
    return { kind: 'activated', evaluation: await this.refresh() };
  }

  async heartbeat(): Promise<void> {
    const state = await this.options.repository.get();
    const client = this.options.client;
    if (!state?.token || !client) {
      await this.refresh();
      return;
    }

    const response = await client.heartbeat(state.token);
    const now = this.clock();
    if (response.kind !== 'ok') {
      this.options.log.warn({ licenseId: state.licenseId }, 'Serveur de licences injoignable pour le heartbeat');
      this.nextHeartbeatAt = now.getTime() + this.heartbeatRetryMs;
      await this.refresh();
      return;
    }

    await this.options.repository.recordHeartbeat({
      status: response.status,
      at: now,
      token: this.acceptRenewal(response.token, state.licenseId),
    });
    this.nextHeartbeatAt = now.getTime() + this.heartbeatIntervalMs;
    await this.refresh();
  }

  private async tick(): Promise<void> {
    try {
      if (this.clock().getTime() >= this.nextHeartbeatAt) {
        await this.heartbeat();
      } else {
        await this.refresh();
      }
    } catch (err) {
      this.options.log.error({ errorName: (err as Error).name }, 'Vérification de licence échouée');
    }
  }

  /**
   * A renewed token arrives in the heartbeat response when the licence was extended or reissued.
   * It is taken only if it verifies and still names this licence and this instance.
   */
  private acceptRenewal(token: string | null, licenseId: string | null): string | null {
    if (!token) return null;
    const verified = verifyLicenseToken(token, this.options.publicKey);
    if (!verified.ok) return null;
    if (verified.payload.licenseId !== licenseId || verified.payload.fingerprint !== this.fingerprint) return null;
    return token;
  }
}
