import { HttpLicenseServerClient } from '../../license/licenseServerClient';

type FakeResponse = { status: number; body?: unknown; invalidJson?: boolean };

function fakeFetch(response: FakeResponse | Error) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (response instanceof Error) throw response;
    const text = response.invalidJson ? '<html>' : JSON.stringify(response.body ?? {});
    return new Response(text, { status: response.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { impl, calls };
}

describe('HttpLicenseServerClient', () => {
  it('posts the code and fingerprint to /v1/activate and returns the token', async () => {
    const { impl, calls } = fakeFetch({ status: 200, body: { data: { token: 'tok.en' }, error: null } });
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.activate('ABCD-EFGH', 'f'.repeat(64))).toEqual({ kind: 'ok', token: 'tok.en' });
    expect(calls[0].url).toBe('https://licences.example.com/v1/activate');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ code: 'ABCD-EFGH', fingerprint: 'f'.repeat(64) });
  });

  it('maps a 404 on activation to rejected, with the HTTP status', async () => {
    const { impl } = fakeFetch({ status: 404, body: { data: null, error: 'refusé' } });
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.activate('ABCD-EFGH', 'f'.repeat(64))).toEqual({ kind: 'rejected', httpStatus: 404 });
  });

  it('maps a 5xx to unavailable, so it cannot be mistaken for a revocation', async () => {
    const { impl } = fakeFetch({ status: 503 });
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.heartbeat('tok.en')).toEqual({ kind: 'unavailable' });
  });

  it('maps a network error to unavailable', async () => {
    const { impl } = fakeFetch(new TypeError('fetch failed'));
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.heartbeat('tok.en')).toEqual({ kind: 'unavailable' });
  });

  it('maps a non-JSON body to unavailable', async () => {
    const { impl } = fakeFetch({ status: 200, invalidJson: true });
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.heartbeat('tok.en')).toEqual({ kind: 'unavailable' });
  });

  it('returns the heartbeat status and an optional renewed token', async () => {
    const { impl, calls } = fakeFetch({ status: 200, body: { data: { status: 'revoked', token: null }, error: null } });
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.heartbeat('tok.en')).toEqual({ kind: 'ok', status: 'revoked', token: null });
    expect(calls[0].url).toBe('https://licences.example.com/v1/heartbeat');
  });

  it('treats an unknown heartbeat status as unavailable', async () => {
    const { impl } = fakeFetch({ status: 200, body: { data: { status: 'maybe' }, error: null } });
    const client = new HttpLicenseServerClient('https://licences.example.com', impl);
    expect(await client.heartbeat('tok.en')).toEqual({ kind: 'unavailable' });
  });
});
