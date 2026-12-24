import {
  createInvoiceDueSoonWorker,
  INVOICE_DUE_SOON_EVENT_TYPE,
  INVOICE_DUE_SOON_WINDOW_DAYS,
} from '../../workers/financialCronWorkers.js';

function buildPrisma(overrides: any = {}) {
  return {
    invoice: { findMany: jest.fn().mockResolvedValue([]) },
    notification: {
      findFirst: jest.fn().mockResolvedValue(null),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    user: { findMany: jest.fn().mockResolvedValue([{ id: 'user-1' }]) },
    ...overrides,
  } as any;
}

const dueToday = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

describe('createInvoiceDueSoonWorker (5-day reminder)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('scans from the start of today up to 5 days ahead', async () => {
    const prisma = buildPrisma();
    await createInvoiceDueSoonWorker(prisma)();

    expect(prisma.invoice.findMany).toHaveBeenCalledTimes(1);
    const where = prisma.invoice.findMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ['sent', 'partial_paid'] });
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    expect(where.dueDate.gte.getTime()).toBe(startOfToday.getTime());
    // Window covers today plus the next 5 calendar days, inclusive.
    expect(where.dueDate.lte.getTime()).toBe(
      startOfToday.getTime() + (INVOICE_DUE_SOON_WINDOW_DAYS + 1) * 86400000 - 1,
    );
  });

  it('creates French notifications for all active users of the invoice org', async () => {
    const prisma = buildPrisma({
      invoice: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'inv-1',
          orgId: 'org-1',
          invoiceNumber: 'INV-2026-0001',
          balanceCents: 125000,
          currency: 'MAD',
          dueDate: dueToday(),
          customer: { name: 'Acme' },
        }]),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'u-1' }, { id: 'u-2' }]) },
    });

    await createInvoiceDueSoonWorker(prisma)();

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', active: true },
      select: { id: true },
    });
    const rows = prisma.notification.createMany.mock.calls[0][0].data;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      userId: 'u-1',
      orgId: 'org-1',
      category: 'invoice',
      severity: 'error',
      entityType: 'invoice',
      entityId: 'inv-1',
      actionUrl: '/finance/invoices/inv-1',
      eventType: INVOICE_DUE_SOON_EVENT_TYPE,
    });
    expect(rows[0].title).toContain('INV-2026-0001');
    expect(rows[0].title).toContain("aujourd'hui");
    expect(rows[0].body).toContain('1250.00 MAD');
    expect(rows[0].body).toContain('Acme');
    expect(rows[0].body).toContain('60 jours');
  });

  it('is idempotent per invoice', async () => {
    const prisma = buildPrisma({
      invoice: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'inv-1',
          orgId: 'org-1',
          invoiceNumber: 'INV-2026-0001',
          balanceCents: 100,
          currency: 'MAD',
          dueDate: new Date(),
          customer: { name: 'Acme' },
        }]),
      },
      notification: {
        findFirst: jest.fn().mockResolvedValue({ id: 'notif-1' }),
        createMany: jest.fn(),
      },
    });

    await createInvoiceDueSoonWorker(prisma)();

    expect(prisma.notification.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        orgId: 'org-1',
        entityType: 'invoice',
        entityId: 'inv-1',
        eventType: INVOICE_DUE_SOON_EVENT_TYPE,
      }),
    }));
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });
});
