import Fastify from 'fastify';

jest.mock('../../di/container.js', () => ({
  container: { resolve: jest.fn(() => ({})) },
}));
jest.mock('../../di/tokens.js', () => ({
  TOKENS: new Proxy({}, { get: (_t, prop) => Symbol.for(String(prop)) }),
}));

import { attachmentRoutes } from '../../routes/attachments';
import { commentRoutes } from '../../routes/comments';
import { commissionRoutes } from '../../routes/commissions';

async function buildApp(register: any, permissions: string[], extraDecorate?: (app: any) => void) {
  const app = Fastify();
  // Some routes expect prisma on the server instance (commissions uses server.prisma).
  (app as any).decorate('prisma', {
    commission: { findMany: jest.fn().mockResolvedValue([]), aggregate: jest.fn().mockResolvedValue({ _sum: {} }) },
    comment: { findMany: jest.fn().mockResolvedValue([]) },
  });
  if (extraDecorate) extraDecorate(app);
  app.addHook('preHandler', async (req) => {
    (req as any).user = { sub: 'u-1', email: 'u@test.com', organizationId: 'org-1', roles: ['x'], permissions };
    (req as any).orgId = 'org-1';
  });
  await app.register(register);
  await app.ready();
  return app;
}

describe('attachments RBAC guard', () => {
  it('blocks upload without documents:write', async () => {
    const app = await buildApp(attachmentRoutes, ['documents:read']);
    const res = await app.inject({ method: 'POST', url: '/api/v1/attachments' });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('blocks delete without documents:write', async () => {
    const app = await buildApp(attachmentRoutes, ['documents:read']);
    const res = await app.inject({ method: 'DELETE', url: '/api/v1/attachments/11111111-1111-4111-8111-111111111111' });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('allows upload with documents:write (passes guard)', async () => {
    const app = await buildApp(attachmentRoutes, ['documents:write']);
    const res = await app.inject({ method: 'POST', url: '/api/v1/attachments' });
    // Guard passes; handler may fail on missing multipart/body, but must not be 403.
    expect(res.statusCode).not.toBe(403);
    await app.close();
  });
});

describe('comments RBAC guard', () => {
  it('blocks write without comments:write', async () => {
    const app = await buildApp(commentRoutes, ['comments:read']);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/comments',
      payload: { entityType: 'shipment', entityId: '11111111-1111-4111-8111-111111111111', body: 'hi' },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('allows write with comments:write (passes guard)', async () => {
    const app = await buildApp(commentRoutes, ['comments:write']);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/comments',
      payload: { entityType: 'shipment', entityId: '11111111-1111-4111-8111-111111111111', body: 'hi' },
    });
    expect(res.statusCode).not.toBe(403);
    await app.close();
  });
});

describe('commissions RBAC guard', () => {
  it('blocks read without commissions:read', async () => {
    const app = await buildApp(commissionRoutes, ['shipments:read']);
    const res = await app.inject({ method: 'GET', url: '/api/v1/commissions' });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('blocks mutation without commissions:write', async () => {
    const app = await buildApp(commissionRoutes, ['commissions:read']);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/commissions',
      payload: { userId: 'u1', shipmentId: 's1', amount: 10 },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('allows read with commissions:read', async () => {
    const app = await buildApp(commissionRoutes, ['commissions:read']);
    const res = await app.inject({ method: 'GET', url: '/api/v1/commissions' });
    expect(res.statusCode).not.toBe(403);
    await app.close();
  });
});
