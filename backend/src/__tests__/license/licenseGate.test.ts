import Fastify, { type FastifyInstance } from 'fastify';
import { LICENSE_ERROR_CODES } from '@open-tms/shared';
import { registerLicenseGate, LICENSE_EXEMPT_ROUTES } from '../../license/licenseGate';
import { isLicenceEnforced } from '../../license/licenseProfile';
import type { LicenseEvaluation } from '../../license/licenseEvaluation';

const REFUSED: LicenseEvaluation = {
  status: 'missing',
  allowsMutations: false,
  message: "Aucune licence n'est activée sur cette installation. Les modifications sont désactivées.",
  errorCode: LICENSE_ERROR_CODES.missing,
  plan: null,
  expiresAt: null,
  graceEndsAt: null,
};

const ALLOWED: LicenseEvaluation = {
  ...REFUSED,
  status: 'ok',
  allowsMutations: true,
  message: 'Licence active.',
  errorCode: null,
};

async function buildApp(evaluation: LicenseEvaluation): Promise<FastifyInstance> {
  const app = Fastify();
  registerLicenseGate(app, () => evaluation);

  app.get('/api/v1/shipments', async () => ({ data: [], error: null }));
  app.post('/api/v1/shipments', async () => ({ data: { id: 's1' }, error: null }));
  app.put('/api/v1/shipments/:id', async () => ({ data: { id: 's1' }, error: null }));
  app.patch('/api/v1/shipments/:id', async () => ({ data: { id: 's1' }, error: null }));
  app.delete('/api/v1/shipments/:id', async () => ({ data: null, error: null }));
  app.post('/api/v1/auth/login', async () => ({ data: { token: 'x' }, error: null }));
  app.post('/api/v1/license/activate', async () => ({ data: { status: 'ok' }, error: null }));
  app.get('/health', async () => ({ status: 'ok' }));

  await app.ready();
  return app;
}

describe('licence gate', () => {
  const originalProfile = process.env.BUILD_PROFILE;

  afterEach(() => {
    if (originalProfile === undefined) delete process.env.BUILD_PROFILE;
    else process.env.BUILD_PROFILE = originalProfile;
  });

  beforeEach(() => {
    process.env.BUILD_PROFILE = 'client';
  });

  it.each([
    ['POST', '/api/v1/shipments'],
    ['PUT', '/api/v1/shipments/s1'],
    ['PATCH', '/api/v1/shipments/s1'],
    ['DELETE', '/api/v1/shipments/s1'],
  ])('refuses %s %s without a licence, with a stable error code', async (method, url) => {
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: method as 'POST', url });
    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(body.data).toBeNull();
    expect(body.error).toContain('désactivées');
    expect(body.code).toBe(LICENSE_ERROR_CODES.missing);
    await app.close();
  });

  it('keeps GET readable without a licence', async () => {
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'GET', url: '/api/v1/shipments' });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('keeps the login route reachable without a licence', async () => {
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: {} });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('keeps the activation route reachable without a licence', async () => {
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'POST', url: '/api/v1/license/activate', payload: { code: 'ABCDEFGH' } });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('keeps health reachable without a licence', async () => {
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('allows mutations when the licence allows them', async () => {
    const app = await buildApp(ALLOWED);
    const res = await app.inject({ method: 'POST', url: '/api/v1/shipments', payload: {} });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('does not change the response for an unknown route', async () => {
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'POST', url: '/api/v1/does-not-exist', payload: {} });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('does not enforce under the demo profile', async () => {
    process.env.BUILD_PROFILE = 'demo';
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'POST', url: '/api/v1/shipments', payload: {} });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('enforces under an unset profile (fails closed)', async () => {
    delete process.env.BUILD_PROFILE;
    const app = await buildApp(REFUSED);
    const res = await app.inject({ method: 'POST', url: '/api/v1/shipments', payload: {} });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('exempts only the documented auth, activation and health routes', () => {
    expect([...LICENSE_EXEMPT_ROUTES].sort()).toEqual([
      '/api/v1/auth/change-password',
      '/api/v1/auth/forgot-password',
      '/api/v1/auth/login',
      '/api/v1/auth/logout',
      '/api/v1/carrier-portal/change-password',
      '/api/v1/carrier-portal/login',
      '/api/v1/customer-portal/change-password',
      '/api/v1/customer-portal/login',
      '/api/v1/license/activate',
      '/api/v1/share/:token/authenticate',
      '/health',
    ]);
  });
});

describe('isLicenceEnforced', () => {
  const original = process.env.BUILD_PROFILE;
  afterEach(() => {
    if (original === undefined) delete process.env.BUILD_PROFILE;
    else process.env.BUILD_PROFILE = original;
  });

  it.each([
    ['demo', false],
    [' DEMO ', false],
    ['client', true],
    ['', true],
    ['typo', true],
  ])('BUILD_PROFILE=%j enforces: %s', (value, enforced) => {
    process.env.BUILD_PROFILE = value;
    expect(isLicenceEnforced()).toBe(enforced);
  });

  it('enforces when BUILD_PROFILE is unset', () => {
    delete process.env.BUILD_PROFILE;
    expect(isLicenceEnforced()).toBe(true);
  });
});
