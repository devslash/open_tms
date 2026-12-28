/**
 * Cross-tenant authorization (BOLA / IDOR) tests at the route level.
 *
 * These tests verify that an authenticated user belonging to tenant `org-a`
 * cannot read, update, archive, or otherwise touch a row owned by tenant
 * `org-b`, even when they know the target row's UUID.
 *
 * Pattern: build a real Fastify app, register the route plugin, spy on the
 * DI container's `resolve` to return doubles, fix `req.orgId` via a
 * preHandler (standing in for registerOrgScope), then `app.inject()` requests
 * as org-a against org-b ids.
 *
 * Expected result: 404 (row "not found" from the caller's perspective — no
 * distinction between "does not exist" and "belongs to another tenant").
 *
 * Note on DI mocking: `orders.ts` and `customers.ts` import from
 * `../di/index.js`, which transitively loads `pg-boss` (ESM-only, incompatible
 * with Jest CJS). We mock `../../di/index.js` to re-export the real container
 * singleton from `../di/container.js` (no pg-boss chain) plus real TOKENS.
 * This lets us `jest.spyOn(container, 'resolve')` without pulling in ESM.
 */

import Fastify, { type FastifyInstance } from 'fastify';
import { container } from '../../di/container.js';
import { TOKENS } from '../../di/tokens.js';

// Mock di/index.js to avoid the pg-boss ESM chain while keeping the real
// container singleton (shared with routes that import from di/index.js).
jest.mock('../../di/index.js', () => ({
  container: jest.requireActual('../../di/container.js').container,
  TOKENS: jest.requireActual('../../di/tokens.js').TOKENS,
  registerDependencies: jest.fn(),
}));

import { shipmentRoutes } from '../../routes/shipments.js';
import { orderRoutes } from '../../routes/orders.js';
import { customerRoutes } from '../../routes/customers.js';
import { roleRoutes } from '../../routes/roles.js';
import { invoiceRoutes } from '../../routes/invoices.js';
import { chargeRoutes } from '../../routes/charges.js';

// ── Minimal command bus mock ──────────────────────────────────────────────

const mockDispatch = jest.fn().mockResolvedValue({
  success: true,
  data: { ok: true },
  events: [],
});

// ── Prisma double with operator support (in, not, gte, lte, contains) ─────

function matchValue(rowValue: any, cond: any): boolean {
  if (cond === undefined) return true;
  if (cond === null) return rowValue === null;
  if (typeof cond === 'object' && !Array.isArray(cond)) {
    // Prisma operators
    if ('in' in cond) return Array.isArray(cond.in) && cond.in.includes(rowValue);
    if ('not' in cond) return rowValue !== cond.not;
    if ('gte' in cond) return new Date(rowValue) >= new Date(cond.gte);
    if ('lte' in cond) return new Date(rowValue) <= new Date(cond.lte);
    if ('gt' in cond) return new Date(rowValue) > new Date(cond.gt);
    if ('lt' in cond) return new Date(rowValue) < new Date(cond.lt);
    if ('contains' in cond)
      return String(rowValue ?? '').toLowerCase().includes(String(cond.contains).toLowerCase());
    // Fallback: direct object equality
    return rowValue === cond;
  }
  return rowValue === cond;
}

function whereMatches(row: Record<string, any>, where: Record<string, any>): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === '__table') return true;
    return matchValue(row[k], v);
  });
}

const SHIPMENT_IDS = {
  a: '00000000-0000-4000-8000-00000000001a',
  b: '00000000-0000-4000-8000-00000000001b',
};
const ORDER_IDS = {
  a: '00000000-0000-4000-8000-00000000002a',
  b: '00000000-0000-4000-8000-00000000002b',
};
const CUSTOMER_IDS = {
  a: '00000000-0000-4000-8000-00000000003a',
  b: '00000000-0000-4000-8000-00000000003b',
};

function makeModelDouble(tableRows: Array<Record<string, any>>): any {
  const findFirst = jest.fn().mockImplementation(({ where }: any) =>
    Promise.resolve(tableRows.find((r) => whereMatches(r, where ?? {})) ?? null)
  );
  const findMany = jest.fn().mockImplementation(({ where }: any) =>
    Promise.resolve(tableRows.filter((r) => whereMatches(r, where ?? {})))
  );
  const findUnique = jest.fn().mockImplementation(({ where }: any) =>
    Promise.resolve(tableRows.find((r) => whereMatches(r, where ?? {})) ?? null)
  );
  return { findFirst, findMany, findUnique };
}

function makePrisma(rows: Record<string, Array<Record<string, any>>>): any {
  return {
    shipment: makeModelDouble(rows.shipment ?? []),
    order: makeModelDouble(rows.order ?? []),
    customer: makeModelDouble(rows.customer ?? []),
    shipmentReadModel: makeModelDouble(rows.shipmentReadModel ?? []),
    orderReadModel: makeModelDouble(rows.orderReadModel ?? []),
  };
}

// ── Repository doubles ────────────────────────────────────────────────────

function repoDouble(rows: Array<Record<string, any>>): any {
  return new Proxy({}, {
    get: (_target: any, prop: string) => {
      if (prop === 'findById') {
        return (id: string, orgId: string) =>
          Promise.resolve(rows.find((r) => r.id === id && r.orgId === orgId) ?? null);
      }
      if (prop === 'findByIdIncludingArchived') {
        return (id: string, orgId: string) =>
          Promise.resolve(rows.find((r) => r.id === id && r.orgId === orgId) ?? null);
      }
      if (prop === 'all') {
        return (orgId: string) => Promise.resolve(rows.filter((r) => r.orgId === orgId));
      }
      if (prop === 'findByCustomerId') {
        return (customerId: string, opts: { orgId: string }) =>
          Promise.resolve(
            rows.filter((r) => r.customerId === customerId && r.orgId === opts.orgId)
          );
      }
      if (prop === 'findByOrderNumber') {
        return (number: string, orgId: string) =>
          Promise.resolve(
            rows.find((r) => r.orderNumber === number && r.orgId === orgId) ?? null
          );
      }
      if (prop === 'findFirst') {
        return (args: { where: any }) =>
          Promise.resolve(rows.find((r) => whereMatches(r, args.where ?? {})) ?? null);
      }
      if (prop === 'findMany') {
        return (args: { where: any }) =>
          Promise.resolve(rows.filter((r) => whereMatches(r, args.where ?? {})));
      }
      if (prop === 'create' || prop === 'update' || prop === 'delete' ||
          prop === 'createMany' || prop === 'deleteMany') {
        return jest.fn().mockResolvedValue({});
      }
      return () => Promise.resolve(null);
    },
  });
}

// ── App builder ───────────────────────────────────────────────────────────

function setupContainer(
  prisma: any,
  rowsByTable: Record<string, Array<Record<string, any>>>
) {
  const repos: Record<string, any> = {};
  for (const [table, rows] of Object.entries(rowsByTable)) {
    repos[table] = repoDouble(rows);
  }

  jest.spyOn(container, 'resolve').mockImplementation((token: symbol) => {
    if (token === TOKENS.ICommandBus) {
      return { dispatch: mockDispatch };
    }
    const tokenName = token.toString();
    const tableMatch = Object.keys(rowsByTable).find((t) =>
      tokenName.toUpperCase().includes(t.toUpperCase())
    );
    if (tableMatch) return repos[tableMatch];
    if (token === TOKENS.PrismaClient) return prisma;
    return {};
  });
}

async function buildApp(
  plugin: (server: FastifyInstance) => Promise<void>,
  orgId: string,
  prisma: any,
  rowsByTable: Record<string, Array<Record<string, any>>>
) {
  setupContainer(prisma, rowsByTable);

  const app = Fastify();
  app.decorate('prisma', prisma);
  app.addHook('preHandler', async (req) => {
    (req as any).orgId = orgId;
    (req as any).user = {
      sub: 'user-1',
      email: 'user@org-a.test',
      roles: ['dispatcher'],
      permissions: [
        'shipments:read', 'shipments:write', 'shipments:delete',
        'orders:read', 'orders:write', 'orders:delete',
        'customers:read', 'customers:write', 'customers:delete',
        '*',
      ],
      organizationId: orgId,
    };
  });
  await app.register(plugin);
  return app;
}

const inject = (app: FastifyInstance) => (
  method: string,
  url: string,
  payload?: any
) =>
  app.inject({ method: method as any, url, ...(payload ? { payload: payload } : {}) });

// ── Shipment routes ───────────────────────────────────────────────────────

describe('Cross-tenant authorization — Shipments', () => {
  const prisma = makePrisma({
    shipment: [
      { id: SHIPMENT_IDS.a, orgId: 'org-a', reference: 'REF-A', deletedAt: null },
      { id: SHIPMENT_IDS.b, orgId: 'org-b', reference: 'REF-B', deletedAt: null },
    ],
    shipmentReadModel: [
      { id: SHIPMENT_IDS.a, orgId: 'org-a', status: 'draft', archived: false },
      { id: SHIPMENT_IDS.b, orgId: 'org-b', status: 'draft', archived: false },
    ],
  });

  const rowsByTable = {
    shipment: [
      { id: SHIPMENT_IDS.a, orgId: 'org-a', reference: 'REF-A', deletedAt: null },
      { id: SHIPMENT_IDS.b, orgId: 'org-b', reference: 'REF-B', deletedAt: null },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(shipmentRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('GET /api/v1/shipments/:id — org-a cannot read org-b shipment by UUID', async () => {
    const res = await inject(app)('GET', `/api/v1/shipments/${SHIPMENT_IDS.b}`);
    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.body);
    expect(body.data).toBeNull();
  });

  it('GET /api/v1/shipments/:id — org-a can read its own shipment', async () => {
    const res = await inject(app)('GET', `/api/v1/shipments/${SHIPMENT_IDS.a}`);
    expect(res.statusCode).toBe(200);
  });

  it('PUT /api/v1/shipments/:id — org-a cannot update org-b shipment', async () => {
    const res = await inject(app)('PUT', `/api/v1/shipments/${SHIPMENT_IDS.b}`, {
      reference: 'TAMPERED',
    });
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('PUT /api/v1/shipments/:id — org-a can update its own shipment', async () => {
    const res = await inject(app)('PUT', `/api/v1/shipments/${SHIPMENT_IDS.a}`, {
      reference: 'REF-A-UPDATED',
    });
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('DELETE /api/v1/shipments/:id — org-a cannot archive org-b shipment', async () => {
    const res = await inject(app)('DELETE', `/api/v1/shipments/${SHIPMENT_IDS.b}`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('DELETE /api/v1/shipments/:id — org-a can archive its own shipment', async () => {
    const res = await inject(app)('DELETE', `/api/v1/shipments/${SHIPMENT_IDS.a}`);
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('POST /api/v1/shipments/:id/soft-delete — org-a cannot soft-delete org-b shipment', async () => {
    const res = await inject(app)('POST', `/api/v1/shipments/${SHIPMENT_IDS.b}/soft-delete`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('POST /api/v1/shipments/:id/unarchive — org-a cannot unarchive org-b shipment', async () => {
    const res = await inject(app)('POST', `/api/v1/shipments/${SHIPMENT_IDS.b}/unarchive`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('POST /api/v1/shipments/:id/transition — org-a cannot transition org-b shipment', async () => {
    const res = await inject(app)('POST', `/api/v1/shipments/${SHIPMENT_IDS.b}/transition`, {
      status: 'in_transit',
    });
    // Request is rejected either by tenant guard (403/404) or body validation (400)
    // before reaching the command bus — no cross-tenant write occurs.
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});

// ── Order routes ──────────────────────────────────────────────────────────

describe('Cross-tenant authorization — Orders', () => {
  const prisma = makePrisma({
    order: [
      { id: ORDER_IDS.a, orgId: 'org-a', orderNumber: 'PO-A', deletedAt: null },
      { id: ORDER_IDS.b, orgId: 'org-b', orderNumber: 'PO-B', deletedAt: null },
    ],
    orderReadModel: [
      { id: ORDER_IDS.a, orgId: 'org-a', status: 'pending' },
      { id: ORDER_IDS.b, orgId: 'org-b', status: 'pending' },
    ],
  });

  const rowsByTable = {
    order: [
      { id: ORDER_IDS.a, orgId: 'org-a', orderNumber: 'PO-A', deletedAt: null },
      { id: ORDER_IDS.b, orgId: 'org-b', orderNumber: 'PO-B', deletedAt: null },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(orderRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('GET /api/v1/orders/:id — org-a cannot read org-b order by UUID', async () => {
    const res = await inject(app)('GET', `/api/v1/orders/${ORDER_IDS.b}`);
    expect(res.statusCode).toBe(404);
  });

  it('GET /api/v1/orders/:id — org-a can read its own order', async () => {
    const res = await inject(app)('GET', `/api/v1/orders/${ORDER_IDS.a}`);
    expect(res.statusCode).toBe(200);
  });

  it('PUT /api/v1/orders/:id — org-a cannot update org-b order', async () => {
    const res = await inject(app)('PUT', `/api/v1/orders/${ORDER_IDS.b}`, {
      status: 'cancelled',
    });
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('PUT /api/v1/orders/:id — org-a can update its own order', async () => {
    const res = await inject(app)('PUT', `/api/v1/orders/${ORDER_IDS.a}`, {
      status: 'verified',
    });
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('DELETE /api/v1/orders/:id — org-a cannot archive org-b order', async () => {
    const res = await inject(app)('DELETE', `/api/v1/orders/${ORDER_IDS.b}`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('DELETE /api/v1/orders/:id — org-a can archive its own order', async () => {
    const res = await inject(app)('DELETE', `/api/v1/orders/${ORDER_IDS.a}`);
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('POST /api/v1/orders/:id/soft-delete — org-a cannot soft-delete org-b order', async () => {
    const res = await inject(app)('POST', `/api/v1/orders/${ORDER_IDS.b}/soft-delete`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('POST /api/v1/orders/:id/unarchive — org-a cannot unarchive org-b order', async () => {
    const res = await inject(app)('POST', `/api/v1/orders/${ORDER_IDS.b}/unarchive`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});

// ── Customer routes ───────────────────────────────────────────────────────

describe('Cross-tenant authorization — Customers', () => {
  const prisma = makePrisma({
    customer: [
      { id: CUSTOMER_IDS.a, orgId: 'org-a', name: 'Acme', archived: false },
      { id: CUSTOMER_IDS.b, orgId: 'org-b', name: 'Conglom-O', archived: false },
    ],
  });

  const rowsByTable = {
    customer: [
      { id: CUSTOMER_IDS.a, orgId: 'org-a', name: 'Acme', archived: false },
      { id: CUSTOMER_IDS.b, orgId: 'org-b', name: 'Conglom-O', archived: false },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(customerRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('GET /api/v1/customers/:id — org-a cannot read org-b customer by UUID', async () => {
    const res = await inject(app)('GET', `/api/v1/customers/${CUSTOMER_IDS.b}`);
    expect(res.statusCode).toBe(404);
  });

  it('GET /api/v1/customers/:id — org-a can read its own customer', async () => {
    const res = await inject(app)('GET', `/api/v1/customers/${CUSTOMER_IDS.a}`);
    expect(res.statusCode).toBe(200);
  });

  it('PUT /api/v1/customers/:id — org-a cannot update org-b customer', async () => {
    const res = await inject(app)('PUT', `/api/v1/customers/${CUSTOMER_IDS.b}`, {
      name: 'TAMPERED',
    });
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('PUT /api/v1/customers/:id — org-a can update its own customer', async () => {
    const res = await inject(app)('PUT', `/api/v1/customers/${CUSTOMER_IDS.a}`, {
      name: 'Acme Updated',
    });
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('DELETE /api/v1/customers/:id — org-a cannot archive org-b customer', async () => {
    const res = await inject(app)('DELETE', `/api/v1/customers/${CUSTOMER_IDS.b}`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('DELETE /api/v1/customers/:id — org-a can archive its own customer', async () => {
    const res = await inject(app)('DELETE', `/api/v1/customers/${CUSTOMER_IDS.a}`);
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('GET /api/v1/customers — list only returns org-a customers', async () => {
    const res = await inject(app)('GET', '/api/v1/customers');
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    const ids = (body.data as Array<{ id: string }>).map((c: { id: string }) => c.id);
    expect(ids).toContain(CUSTOMER_IDS.a);
    expect(ids).not.toContain(CUSTOMER_IDS.b);
  });
});

// ── Bulk operations ───────────────────────────────────────────────────────

describe('Cross-tenant authorization — Bulk operations', () => {
  const prisma = makePrisma({
    shipment: [
      { id: SHIPMENT_IDS.a, orgId: 'org-a', deletedAt: null },
      { id: SHIPMENT_IDS.b, orgId: 'org-b', deletedAt: null },
    ],
  });

  const rowsByTable = {
    shipment: [
      { id: SHIPMENT_IDS.a, orgId: 'org-a', deletedAt: null },
      { id: SHIPMENT_IDS.b, orgId: 'org-b', deletedAt: null },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(shipmentRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('POST /api/v1/shipments/bulk-archive — org-b ids are filtered out', async () => {
    const res = await inject(app)('POST', '/api/v1/shipments/bulk-archive', {
      ids: [SHIPMENT_IDS.a, SHIPMENT_IDS.b],
    });
    expect(res.statusCode).toBe(200);
    // Verify the guard query is scoped to org-a (tenant isolation at query level).
    const findManyCalls = (prisma.shipment.findMany as jest.Mock).mock.calls;
    const bulkCall = findManyCalls.find(
      (c) => c[0]?.where?.orgId === 'org-a' && c[0]?.where?.id?.in
    );
    expect(bulkCall).toBeDefined();
    expect(bulkCall![0].where.orgId).toBe('org-a');
    expect(bulkCall![0].where.id.in).toEqual(expect.arrayContaining([SHIPMENT_IDS.a]));
    // The where clause carries orgId so org-b rows cannot match even if listed in id.in.
  });
});

// ── Role ownership (createdByOrgId) ──────────────────────────────────────

describe('Cross-tenant authorization — Role ownership', () => {
  const ROLE_IDS = {
    a: '00000000-0000-4000-8000-00000000004a', // custom role owned by org-a
    b: '00000000-0000-4000-8000-00000000004b', // custom role owned by org-b
  };

  // Prisma double where Role has createdByOrgId.
  const prisma = {
    role: {
      findUnique: jest.fn().mockImplementation(({ where }: any) => {
        if (where.id === ROLE_IDS.a) {
          return Promise.resolve({ id: ROLE_IDS.a, name: 'Role A', isSystem: false, createdByOrgId: 'org-a' });
        }
        if (where.id === ROLE_IDS.b) {
          return Promise.resolve({ id: ROLE_IDS.b, name: 'Role B', isSystem: false, createdByOrgId: 'org-b' });
        }
        return Promise.resolve(null);
      }),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'r-new' }),
      update: jest.fn().mockResolvedValue({ id: ROLE_IDS.a }),
      delete: jest.fn().mockResolvedValue({}),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({ id: 'u-1', organizationId: 'org-a' }),
    },
    userRole: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'ur-1' }),
    },
  } as any;

  const rowsByTable = {
    role: [
      { id: ROLE_IDS.a, orgId: 'org-a', name: 'Role A', isSystem: false, createdByOrgId: 'org-a' },
      { id: ROLE_IDS.b, orgId: 'org-b', name: 'Role B', isSystem: false, createdByOrgId: 'org-b' },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(roleRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('GET /api/v1/roles/:id — org-a can read its own custom role', async () => {
    const res = await inject(app)('GET', `/api/v1/roles/${ROLE_IDS.a}`);
    expect(res.statusCode).toBe(200);
  });

  it('GET /api/v1/roles/:id — org-a cannot read org-b custom role', async () => {
    const res = await inject(app)('GET', `/api/v1/roles/${ROLE_IDS.b}`);
    expect(res.statusCode).toBe(404);
  });

  it('PUT /api/v1/roles/:id — org-a cannot update org-b custom role', async () => {
    const res = await inject(app)('PUT', `/api/v1/roles/${ROLE_IDS.b}`, {
      permissions: ['shipments:read'],
    });
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(prisma.role.update).not.toHaveBeenCalled();
  });

  it('PUT /api/v1/roles/:id — org-a can update its own custom role', async () => {
    const res = await inject(app)('PUT', `/api/v1/roles/${ROLE_IDS.a}`, {
      permissions: ['shipments:read'],
    });
    expect(res.statusCode).toBe(200);
    expect(prisma.role.update).toHaveBeenCalled();
  });

  it('DELETE /api/v1/roles/:id — org-a cannot delete org-b custom role', async () => {
    const res = await inject(app)('DELETE', `/api/v1/roles/${ROLE_IDS.b}`);
    expect(res.statusCode).toBe(404);
    expect(prisma.role.delete).not.toHaveBeenCalled();
  });

  it('DELETE /api/v1/roles/:id — org-a can delete its own custom role', async () => {
    const res = await inject(app)('DELETE', `/api/v1/roles/${ROLE_IDS.a}`);
    expect(res.statusCode).toBe(200);
    expect(prisma.role.delete).toHaveBeenCalled();
  });

  it('POST /api/v1/roles/:roleId/users/:userId — org-a cannot assign org-b role to its user', async () => {
    const res = await inject(app)('POST', `/api/v1/roles/${ROLE_IDS.b}/users/u-1`);
    expect(res.statusCode).toBe(404);
    expect(prisma.userRole.create).not.toHaveBeenCalled();
  });

  it('POST /api/v1/roles/:roleId/users/:userId — org-a can assign its own role to its user', async () => {
    const res = await inject(app)('POST', `/api/v1/roles/${ROLE_IDS.a}/users/u-1`);
    expect(res.statusCode).toBe(201);
    expect(prisma.userRole.create).toHaveBeenCalled();
  });
});

// ── Financial: Invoices (cross-tenant BOLA) ──────────────────────────────

describe('Cross-tenant authorization — Invoices', () => {
  const INVOICE_IDS = {
    a: '00000000-0000-4000-8000-00000000005a',
    b: '00000000-0000-4000-8000-00000000005b',
  };

  const prisma = {
    invoice: {
      findFirst: jest.fn().mockImplementation(({ where }: any) => {
        if (where.id === INVOICE_IDS.a && where.orgId === 'org-a') {
          return Promise.resolve({ id: INVOICE_IDS.a, orgId: 'org-a', invoiceNumber: 'INV-A' });
        }
        if (where.id === INVOICE_IDS.b && where.orgId === 'org-b') {
          return Promise.resolve({ id: INVOICE_IDS.b, orgId: 'org-b', invoiceNumber: 'INV-B' });
        }
        return Promise.resolve(null);
      }),
      findMany: jest.fn().mockResolvedValue([
        { id: INVOICE_IDS.a, orgId: 'org-a', invoiceNumber: 'INV-A' },
      ]),
    },
    invoiceReadModel: {
      findMany: jest.fn().mockResolvedValue([
        { id: INVOICE_IDS.a, orgId: 'org-a', status: 'sent' },
      ]),
    },
  } as any;

  const rowsByTable = {
    invoice: [
      { id: INVOICE_IDS.a, orgId: 'org-a', invoiceNumber: 'INV-A' },
      { id: INVOICE_IDS.b, orgId: 'org-b', invoiceNumber: 'INV-B' },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(invoiceRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('GET /api/v1/invoices/:id — org-a cannot read org-b invoice by UUID', async () => {
    const res = await inject(app)('GET', `/api/v1/invoices/${INVOICE_IDS.b}`);
    expect(res.statusCode).toBe(404);
  });

  it('GET /api/v1/invoices/:id — org-a can read its own invoice', async () => {
    const res = await inject(app)('GET', `/api/v1/invoices/${INVOICE_IDS.a}`);
    expect(res.statusCode).toBe(200);
  });

  it('POST /api/v1/invoices/:id/approve — org-a cannot approve org-b invoice', async () => {
    const res = await inject(app)('POST', `/api/v1/invoices/${INVOICE_IDS.b}/approve`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('POST /api/v1/invoices/:id/approve — org-a can approve its own invoice', async () => {
    const res = await inject(app)('POST', `/api/v1/invoices/${INVOICE_IDS.a}/approve`);
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('POST /api/v1/invoices/:id/send — org-a cannot send org-b invoice', async () => {
    const res = await inject(app)('POST', `/api/v1/invoices/${INVOICE_IDS.b}/send`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('POST /api/v1/invoices/:id/send — org-a can send its own invoice', async () => {
    const res = await inject(app)('POST', `/api/v1/invoices/${INVOICE_IDS.a}/send`);
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });
});

// ── Financial: Charges (cross-tenant BOLA) ───────────────────────────────

describe('Cross-tenant authorization — Charges', () => {
  const CHARGE_IDS = {
    a: '00000000-0000-4000-8000-00000000006a',
    b: '00000000-0000-4000-8000-00000000006b',
  };

  const prisma = {
    charge: {
      findById: jest.fn().mockImplementation((id: string, orgId: string) => {
        if (id === CHARGE_IDS.a && orgId === 'org-a') {
          return Promise.resolve({ id: CHARGE_IDS.a, orgId: 'org-a' });
        }
        if (id === CHARGE_IDS.b && orgId === 'org-b') {
          return Promise.resolve({ id: CHARGE_IDS.b, orgId: 'org-b' });
        }
        return Promise.resolve(null);
      }),
    },
  } as any;

  const rowsByTable = {
    charge: [
      { id: CHARGE_IDS.a, orgId: 'org-a' },
      { id: CHARGE_IDS.b, orgId: 'org-b' },
    ],
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeEach(async () => {
    mockDispatch.mockReset().mockResolvedValue({ success: true, data: { ok: true }, events: () => [] });
    app = await buildApp(chargeRoutes, 'org-a', prisma, rowsByTable);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('GET /api/v1/charges/:id — org-a cannot read org-b charge by UUID', async () => {
    const res = await inject(app)('GET', `/api/v1/charges/${CHARGE_IDS.b}`);
    expect(res.statusCode).toBe(404);
  });

  it('GET /api/v1/charges/:id — org-a can read its own charge', async () => {
    const res = await inject(app)('GET', `/api/v1/charges/${CHARGE_IDS.a}`);
    expect(res.statusCode).toBe(200);
  });

  it('POST /api/v1/charges/:id/approve — org-a cannot approve org-b charge', async () => {
    const res = await inject(app)('POST', `/api/v1/charges/${CHARGE_IDS.b}/approve`);
    expect(res.statusCode).toBe(404);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('POST /api/v1/charges/:id/approve — org-a can approve its own charge', async () => {
    const res = await inject(app)('POST', `/api/v1/charges/${CHARGE_IDS.a}/approve`);
    expect(res.statusCode).toBe(200);
    expect(mockDispatch).toHaveBeenCalled();
  });
});
