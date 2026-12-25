import type { LicenseHeartbeatStatus } from '@open-tms/shared';

export type ActivationResponse =
  | { kind: 'ok'; token: string }
  | { kind: 'rejected'; httpStatus: number }
  | { kind: 'unavailable' };

export type HeartbeatResponse =
  | { kind: 'ok'; status: LicenseHeartbeatStatus; token: string | null }
  | { kind: 'rejected'; httpStatus: number }
  | { kind: 'unavailable' };

export interface ILicenseServerClient {
  activate(code: string, fingerprint: string): Promise<ActivationResponse>;
  heartbeat(token: string): Promise<HeartbeatResponse>;
}

const REQUEST_TIMEOUT_MS = 10_000;
const HEARTBEAT_STATUSES: readonly LicenseHeartbeatStatus[] = ['active', 'expired', 'revoked'];

/**
 * Talks to the license server (license-server/). Every failure is mapped to a result, never thrown:
 * a network error is `unavailable`, which the caller treats as "try again later", not as revocation.
 */
export class HttpLicenseServerClient implements ILicenseServerClient {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async activate(code: string, fingerprint: string): Promise<ActivationResponse> {
    const response = await this.post('/v1/activate', { code, fingerprint });
    if (response.kind !== 'ok') return response;
    const token = response.data?.token;
    if (typeof token !== 'string') return { kind: 'unavailable' };
    return { kind: 'ok', token };
  }

  async heartbeat(token: string): Promise<HeartbeatResponse> {
    const response = await this.post('/v1/heartbeat', { token });
    if (response.kind !== 'ok') return response;
    const status = response.data?.status;
    if (!HEARTBEAT_STATUSES.includes(status)) return { kind: 'unavailable' };
    const nextToken = typeof response.data?.token === 'string' ? response.data.token : null;
    return { kind: 'ok', status, token: nextToken };
  }

  private async post(
    path: string,
    body: unknown,
  ): Promise<{ kind: 'ok'; data: any } | { kind: 'rejected'; httpStatus: number } | { kind: 'unavailable' }> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return { kind: 'unavailable' };
    }

    if (response.status >= 500) return { kind: 'unavailable' };
    if (!response.ok) return { kind: 'rejected', httpStatus: response.status };

    try {
      const json = (await response.json()) as { data?: any };
      return { kind: 'ok', data: json.data ?? null };
    } catch {
      return { kind: 'unavailable' };
    }
  }
}
