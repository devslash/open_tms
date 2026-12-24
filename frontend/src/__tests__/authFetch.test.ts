import { installAuthFetchInterceptor } from '../authFetch';

/**
 * The fetch interceptor must attach the bearer token to every authenticated theme endpoint.
 * Regression: `/api/v1/theme` was matched as a public prefix, so logo uploads and other theme
 * writes went out without `Authorization` and the API answered 401 "Authorization header required".
 */
describe('authFetch Authorization header rules', () => {
  const API = 'http://localhost:3001';
  let baseFetch: jest.Mock;

  const authOf = (callIndex = 0): string | null => {
    const init = baseFetch.mock.calls[callIndex]?.[1];
    return init?.headers ? new Headers(init.headers).get('Authorization') : null;
  };

  beforeEach(() => {
    baseFetch = jest.fn().mockResolvedValue({ status: 200, ok: true });
    delete (window as any).__authFetchInstalled;
    window.fetch = baseFetch as unknown as typeof fetch;
    localStorage.setItem('auth_token', 'test-token');
    localStorage.setItem('auth_user', '{}');
    installAuthFetchInterceptor();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('attaches the bearer token to logo uploads', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['x'], { type: 'image/png' }), 'logo.png');
    await window.fetch(`${API}/api/v1/theme/logo`, { method: 'POST', body: formData });

    expect(baseFetch).toHaveBeenCalledTimes(1);
    expect(authOf()).toBe('Bearer test-token');
  });

  it('attaches the bearer token to theme writes, logo removal and email branding', async () => {
    await window.fetch(`${API}/api/v1/theme`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeConfig: { primary: '#1976D2' } }),
    });
    await window.fetch(`${API}/api/v1/theme`, { method: 'DELETE' });
    await window.fetch(`${API}/api/v1/theme/logo`, { method: 'DELETE' });
    await window.fetch(`${API}/api/v1/theme/email-branding`);

    expect(baseFetch).toHaveBeenCalledTimes(4);
    for (let i = 0; i < 4; i++) {
      expect(authOf(i)).toBe('Bearer test-token');
    }
  });

  it('keeps the two public branding reads anonymous', async () => {
    await window.fetch(`${API}/api/v1/theme`);
    await window.fetch(`${API}/api/v1/theme/logo`);

    expect(baseFetch).toHaveBeenCalledTimes(2);
    expect(authOf(0)).toBeNull();
    expect(authOf(1)).toBeNull();
  });

  it('keeps login and share routes anonymous', async () => {
    await window.fetch(`${API}/api/v1/auth/login`, { method: 'POST' });
    await window.fetch(`${API}/api/v1/share/abc123`);

    expect(baseFetch).toHaveBeenCalledTimes(2);
    expect(authOf(0)).toBeNull();
    expect(authOf(1)).toBeNull();
  });
});
