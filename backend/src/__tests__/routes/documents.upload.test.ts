/**
 * Upload into the documents registry (POST /api/v1/documents/upload).
 *
 * The Documents page's Upload button used to be inert and there was no endpoint to store an
 * uploaded file as a GeneratedDocument. These tests cover the multipart contract, the optional
 * entity associations (scoped to the caller's organisation), the permission guard and the
 * file-name sanitising.
 */

import Fastify from 'fastify';
import multipart from '@fastify/multipart';

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const SHIP_A = '11111111-1111-4111-8111-111111111111';
const SHIP_B = '22222222-2222-4222-8222-222222222222';
const CUST_B = '33333333-3333-4333-8333-333333333333';

let permissions: string[] = ['*'];
const storedBinary = new Map<string, Buffer>();
const createdDocs: any[] = [];

const prisma = {
  shipment: {
    findFirst: jest.fn(async ({ where }: any) =>
      where.id === SHIP_A && where.orgId === ORG_A
        ? { id: SHIP_A }
        : where.id === SHIP_B && where.orgId === ORG_B
          ? { id: SHIP_B }
          : null),
  },
  order: { findFirst: jest.fn(async () => null) },
  carrier: { findFirst: jest.fn(async () => null) },
  customer: {
    findFirst: jest.fn(async ({ where }: any) =>
      where.id === CUST_B && where.orgId === ORG_B ? { id: CUST_B } : null),
  },
};

const storage = {
  store: jest.fn(async (key: string, content: Buffer) => {
    storedBinary.set(key, content);
    return key;
  }),
  retrieve: jest.fn(async (key: string) => storedBinary.get(key) ?? Buffer.from('')),
  delete: jest.fn(async () => undefined),
  exists: jest.fn(async () => true),
};

const docRepo = {
  findAll: jest.fn(async () => []),
  create: jest.fn(async (data: any) => {
    const row = {
      id: `doc-${createdDocs.length + 1}`,
      documentNumber: null,
      metadata: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    };
    createdDocs.push(row);
    return row;
  }),
  findById: jest.fn(async () => null),
  delete: jest.fn(async () => false),
};

const services: Record<string, unknown> = {
  PrismaClient: prisma,
  IGeneratedDocumentRepository: docRepo,
  IDocumentTemplateRepository: { findById: jest.fn(), findDefault: jest.fn(), findAll: jest.fn(async () => []) },
  IDocumentGenerationService: {},
  IBinaryStorageProvider: storage,
  IQueueAdapter: { publish: jest.fn() },
};

jest.mock('../../di/container.js', () => ({
  container: { resolve: jest.fn((token: symbol) => services[Symbol.keyFor(token)!]) },
}));
jest.mock('../../di/tokens.js', () => ({
  TOKENS: new Proxy({}, { get: (_t, prop) => Symbol.for(String(prop)) }),
}));

import { documentRoutes } from '../../routes/documents';

function multipartRequest(
  fields: Record<string, string>,
  file?: { filename: string; contentType: string; content: string },
) {
  const boundary = '----docUploadTestBoundary';
  const chunks: Buffer[] = [];
  // File first, fields after - the order a browser FormData sends, and the one that exposed
  // the field-parse race when fields were read from req.file().fields.
  if (file) {
    chunks.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    ));
    chunks.push(Buffer.from(file.content));
    chunks.push(Buffer.from('\r\n'));
  }
  for (const [key, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

async function buildApp() {
  const app = Fastify();
  app.decorate('prisma', prisma as any);
  app.addHook('preHandler', async (req) => {
    (req as any).user = {
      sub: 'u-a',
      organizationId: ORG_A,
      roles: ['admin'],
      permissions,
    };
  });
  await app.register(multipart);
  await app.register(documentRoutes);
  return app;
}

beforeEach(() => {
  jest.clearAllMocks();
  storedBinary.clear();
  createdDocs.length = 0;
  permissions = ['*'];
});

describe('POST /api/v1/documents/upload', () => {
  it('stores the file and creates an attachment document linked to the shipment', async () => {
    const app = await buildApp();
    const { payload, headers } = multipartRequest(
      { shipmentId: SHIP_A, notes: 'CMR signé' },
      { filename: 'CMR.pdf', contentType: 'application/pdf', content: 'PDF-CONTENT' },
    );
    const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toMatchObject({
      error: null,
      data: {
        documentType: 'attachment',
        fileName: 'CMR.pdf',
        mimeType: 'application/pdf',
        fileSize: 'PDF-CONTENT'.length,
        shipmentId: SHIP_A,
        notes: 'CMR signé',
        generatedBy: 'u-a',
        storageBackend: 'database',
      },
    });
    expect(body.data.fileContent).toBeUndefined();
    expect(storage.store).toHaveBeenCalledTimes(1);
    const [key, buffer, metadata] = storage.store.mock.calls[0] as unknown as [string, Buffer, Record<string, string>];
    expect(key).toMatch(/^files\//);
    expect(Buffer.from(buffer).toString()).toBe('PDF-CONTENT');
    expect(metadata).toMatchObject({ 'content-type': 'application/pdf', 'original-filename': 'CMR.pdf' });
    expect(docRepo.create).toHaveBeenCalledWith(expect.objectContaining({ orgId: ORG_A, documentType: 'attachment' }));
    expect(createdDocs).toHaveLength(1);
    await app.close();
  });

  it('uploads without any entity association', async () => {
    const app = await buildApp();
    const { payload, headers } = multipartRequest({}, { filename: 'note.txt', contentType: 'text/plain', content: 'hello' });
    const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });

    expect(res.statusCode).toBe(201);
    expect(res.json().data).toMatchObject({ documentType: 'attachment' });
    expect(res.json().data.shipmentId).toBeUndefined();
    expect(res.json().data.orderId).toBeUndefined();
    expect(res.json().data.carrierId).toBeUndefined();
    expect(res.json().data.customerId).toBeUndefined();
    await app.close();
  });

  it('returns 404 when an association belongs to another organisation', async () => {
    const app = await buildApp();
    const associations: Array<Record<string, string>> = [{ shipmentId: SHIP_B }, { customerId: CUST_B }];
    for (const field of associations) {
      const { payload, headers } = multipartRequest(field, { filename: 'x.txt', contentType: 'text/plain', content: 'x' });
      const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });
      expect(res.statusCode).toBe(404);
    }
    expect(storage.store).not.toHaveBeenCalled();
    expect(docRepo.create).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns 400 for a malformed association id', async () => {
    const app = await buildApp();
    const { payload, headers } = multipartRequest(
      { shipmentId: 'not-a-uuid' },
      { filename: 'x.txt', contentType: 'text/plain', content: 'x' },
    );
    const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/shipmentId/);
    expect(storage.store).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns 400 when no file is sent', async () => {
    const app = await buildApp();
    const { payload, headers } = multipartRequest({ notes: 'no file' });
    const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });

    expect(res.statusCode).toBe(400);
    expect(storage.store).not.toHaveBeenCalled();
    await app.close();
  });

  it('requires documents:generate', async () => {
    permissions = ['documents:read'];
    const app = await buildApp();
    const { payload, headers } = multipartRequest({}, { filename: 'x.txt', contentType: 'text/plain', content: 'x' });
    const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });

    expect(res.statusCode).toBe(403);
    expect(storage.store).not.toHaveBeenCalled();
    expect(docRepo.create).not.toHaveBeenCalled();
    await app.close();
  });

  it('strips path segments from the uploaded file name', async () => {
    const app = await buildApp();
    const { payload, headers } = multipartRequest(
      {},
      { filename: '../../secret/CMR.pdf', contentType: 'application/pdf', content: 'x' },
    );
    const res = await app.inject({ method: 'POST', url: '/api/v1/documents/upload', payload, headers });

    expect(res.statusCode).toBe(201);
    expect(res.json().data.fileName).toBe('CMR.pdf');
    await app.close();
  });
});
