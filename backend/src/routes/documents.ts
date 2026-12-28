import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { container } from '../di/container.js';
import { TOKENS } from '../di/tokens.js';
import { IDocumentTemplateRepository } from '../repositories/DocumentTemplateRepository.js';
import { IGeneratedDocumentRepository } from '../repositories/GeneratedDocumentRepository.js';
import { IDocumentGenerationService, DocumentSourceNotFoundError } from '../services/DocumentGenerationService.js';
import { IBinaryStorageProvider } from '../storage/IBinaryStorageProvider.js';
import { IQueueAdapter } from '../queue/IQueueAdapter.js';
import { QUEUES, type DocumentGenerationKind, type DocumentGenerationJob } from '../queue/events.js';
import { evaluateBolReadiness } from '../services/bolReadiness.js';
import { requirePermission } from '../middleware/jwtAuth.js';
import { registerOrgScope, requireOrgScope } from '../auth/orgScopeMiddleware.js';

const createTemplateSchema = z.object({
  name: z.string().min(1),
  documentType: z.enum(['bol', 'label', 'customs', 'daily_report']),
  description: z.string().optional(),
  htmlTemplate: z.string().min(1),
  config: z.any().optional(),
  isDefault: z.boolean().optional(),
});

const updateTemplateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  htmlTemplate: z.string().min(1).optional(),
  config: z.any().optional(),
  isDefault: z.boolean().optional(),
  active: z.boolean().optional(),
});

const generateBolSchema = z.object({
  shipmentId: z.string().uuid(),
  templateId: z.string().uuid().optional(),
});

const generateLabelsSchema = z.object({
  orderId: z.string().uuid(),
  templateId: z.string().uuid().optional(),
});

const generateCustomsSchema = z.object({
  shipmentId: z.string().uuid(),
  templateId: z.string().uuid().optional(),
});

// Optional entity associations of an uploaded document.
const uploadAssociationsSchema = z.object({
  shipmentId: z.string().uuid().optional(),
  orderId: z.string().uuid().optional(),
  carrierId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
});

const MAX_UPLOAD_SIZE = 50 * 1024 * 1024; // 50 MB, matches the global multipart limit

/**
 * Checks the optional entity associations of an upload against the caller's organisation.
 * Returns the label of the first association that does not exist (or belongs to another
 * organisation), or null when every provided id resolves.
 */
async function findMissingAssociation(
  prisma: PrismaClient,
  orgId: string,
  ids: { shipmentId?: string; orderId?: string; carrierId?: string; customerId?: string },
): Promise<string | null> {
  const checks: Array<[string, string | undefined, () => Promise<unknown>]> = [
    ['Shipment', ids.shipmentId, () => prisma.shipment.findFirst({ where: { id: ids.shipmentId, orgId }, select: { id: true } })],
    ['Order', ids.orderId, () => prisma.order.findFirst({ where: { id: ids.orderId, orgId }, select: { id: true } })],
    ['Carrier', ids.carrierId, () => prisma.carrier.findFirst({ where: { id: ids.carrierId, orgId }, select: { id: true } })],
    ['Customer', ids.customerId, () => prisma.customer.findFirst({ where: { id: ids.customerId, orgId }, select: { id: true } })],
  ];
  for (const [label, id, find] of checks) {
    if (!id) continue;
    if (!(await find())) return label;
  }
  return null;
}

// ── Swagger schema fragments ───────────────────────────────────────────────

const templateObject = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string' },
    documentType: { type: 'string', enum: ['bol', 'label', 'customs', 'daily_report'] },
    description: { type: 'string', nullable: true },
    htmlTemplate: { type: 'string' },
    config: { type: 'object', nullable: true, additionalProperties: true },
    isDefault: { type: 'boolean' },
    active: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
} as const;

const documentMetaObject = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    documentType: { type: 'string', enum: ['bol', 'label', 'customs', 'daily_report', 'attachment'] },
    documentNumber: { type: 'string', nullable: true },
    fileName: { type: 'string' },
    mimeType: { type: 'string' },
    fileSize: { type: 'integer', nullable: true },
    storageKey: { type: 'string', nullable: true },
    storageBackend: { type: 'string', enum: ['s3', 'database'] },
    templateId: { type: 'string', nullable: true },
    shipmentId: { type: 'string', nullable: true },
    orderId: { type: 'string', nullable: true },
    carrierId: { type: 'string', nullable: true },
    customerId: { type: 'string', nullable: true },
    generatedBy: { type: 'string', nullable: true },
    metadata: { type: 'object', nullable: true, additionalProperties: true },
    notes: { type: 'string', nullable: true },
    retentionExpiresAt: { type: 'string', format: 'date-time', nullable: true, description: 'Retention expiry date (default: 10 years from generation)' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
} as const;

const generatedResult = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    fileName: { type: 'string' },
  },
} as const;

const errorResponse = {
  type: 'object',
  properties: {
    data: { type: 'object', nullable: true },
    error: { type: 'string' },
  },
} as const;

const idParam = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid', description: 'Resource ID' },
  },
} as const;

// A shipment or order outside the caller's org reads as missing (#294).
function generationErrorStatus(err: unknown, fallback: 400 | 500): 400 | 404 | 500 {
  return err instanceof DocumentSourceNotFoundError ? 404 : fallback;
}

export async function documentRoutes(server: FastifyInstance) {
  // Every document and template belongs to one organization (#294). Requests without a tenant
  // context are refused before any handler runs.
  await registerOrgScope(server);
  server.addHook('preHandler', requireOrgScope);

  const templateRepo = container.resolve<IDocumentTemplateRepository>(TOKENS.IDocumentTemplateRepository);
  const docRepo = container.resolve<IGeneratedDocumentRepository>(TOKENS.IGeneratedDocumentRepository);
  const docService = container.resolve<IDocumentGenerationService>(TOKENS.IDocumentGenerationService);
  const storageProvider = container.resolve<IBinaryStorageProvider>(TOKENS.IBinaryStorageProvider);
  const prisma = container.resolve<PrismaClient>(TOKENS.PrismaClient);
  // Optional — only present when the queue infra is wired up. Async
  // endpoints fall back to 503 if this isn't available.
  let queueAdapter: IQueueAdapter | null = null;
  try {
    queueAdapter = container.resolve<IQueueAdapter>(TOKENS.IQueueAdapter);
  } catch {
    queueAdapter = null;
  }

  // Helper: enqueue a generation job and return the correlationId clients
  // can use to poll for the resulting GeneratedDocument.
  const enqueueGeneration = async (
    kind: DocumentGenerationKind,
    entityId: string,
    templateId: string | undefined,
    req: FastifyRequest,
  ): Promise<{ correlationId: string; jobId: string }> => {
    if (!queueAdapter) throw new Error('Queue adapter not configured');
    const correlationId = crypto.randomUUID();
    const job: DocumentGenerationJob = {
      kind,
      entityId,
      templateId: templateId ?? null,
      correlationId,
      requestedBy: req.user?.sub ?? null,
      orgId: req.orgId!,
    };
    const jobId = await queueAdapter.publish(QUEUES.DOCUMENT_GENERATION, {
      type: 'document.generation',
      payload: job,
    });
    return { correlationId, jobId };
  };

  // ── Template CRUD ─────────────────────────────────────────────────────

  server.get('/api/v1/document-templates', {
    schema: {
      description: 'List all document templates.',
      tags: ['Document Templates'],
      response: {
        200: {
          type: 'object',
          properties: {
            data: { type: 'array', items: templateObject },
            error: { type: 'object', nullable: true },
          },
        },
      },
    },
  }, async (req) => {
    const templates = await templateRepo.all(req.orgId!);
    return { data: templates, error: null };
  });

  server.get('/api/v1/document-templates/:id', {
    schema: {
      description: 'Get a single document template by ID.',
      tags: ['Document Templates'],
      params: idParam,
      response: {
        200: { type: 'object', properties: { data: templateObject, error: { type: 'object', nullable: true } } },
        400: errorResponse,
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const template = await templateRepo.findById(req.orgId!, id);
    if (!template) {
      reply.code(404);
      return { data: null, error: 'Template not found' };
    }
    return { data: template, error: null };
  });

  server.post('/api/v1/document-templates', {
    schema: {
      description: 'Create a new document template. Templates use Handlebars syntax for variable substitution in HTML.',
      tags: ['Document Templates'],
      body: {
        type: 'object',
        required: ['name', 'documentType', 'htmlTemplate'],
        properties: {
          name: { type: 'string', description: 'Template name (e.g., "International BOL")' },
          documentType: { type: 'string', enum: ['bol', 'label', 'customs', 'daily_report'], description: 'Document type this template is for' },
          description: { type: 'string', description: 'Optional description' },
          htmlTemplate: { type: 'string', description: 'HTML with Handlebars placeholders (e.g., {{bolNumber}})' },
          config: { type: 'object', description: 'Type-specific configuration JSON' },
          isDefault: { type: 'boolean', description: 'Set as default template for this document type' },
        },
      },
      response: { 201: { type: 'object', properties: { data: templateObject, error: { type: 'object', nullable: true } } }, 400: errorResponse },
    },
  }, async (req, reply) => {
    const parsed = createTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }

    const template = await templateRepo.create({ ...parsed.data, orgId: req.orgId! });
    reply.code(201);
    return { data: template, error: null };
  });

  server.put('/api/v1/document-templates/:id', {
    schema: {
      description: 'Update an existing document template.',
      tags: ['Document Templates'],
      params: idParam,
      body: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          htmlTemplate: { type: 'string' },
          config: { type: 'object' },
          isDefault: { type: 'boolean' },
          active: { type: 'boolean' },
        },
      },
      response: {
        200: { type: 'object', properties: { data: templateObject, error: { type: 'object', nullable: true } } },
        400: errorResponse,
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = updateTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }

    const updated = await templateRepo.update(req.orgId!, id, parsed.data);
    if (!updated) {
      reply.code(404);
      return { data: null, error: 'Template not found' };
    }
    return { data: updated, error: null };
  });

  server.delete('/api/v1/document-templates/:id', {
    schema: {
      description: 'Delete a document template.',
      tags: ['Document Templates'],
      params: idParam,
      response: {
        200: { type: 'object', properties: { data: { type: 'object', properties: { message: { type: 'string' } } }, error: { type: 'object', nullable: true } } },
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const deleted = await templateRepo.delete(req.orgId!, id);
    if (!deleted) {
      reply.code(404);
      return { data: null, error: 'Template not found' };
    }
    return { data: { message: 'Template deleted' }, error: null };
  });

  // ── Document Generation ───────────────────────────────────────────────

  server.post('/api/v1/documents/generate/bol', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Generate a Bill of Lading PDF for a shipment. The BOL number is auto-incremented per organization. The generated document is stored via the configured storage provider (S3 or database).',
      tags: ['Document Generation'],
      body: {
        type: 'object',
        required: ['shipmentId'],
        properties: {
          shipmentId: { type: 'string', format: 'uuid', description: 'Shipment to generate BOL for' },
          templateId: { type: 'string', format: 'uuid', description: 'Custom template ID (uses default if omitted)' },
        },
      },
      response: {
        201: { type: 'object', properties: { data: generatedResult, error: { type: 'object', nullable: true } } },
        400: errorResponse,
        404: errorResponse,
        500: errorResponse,
      },
    },
  }, async (req, reply) => {
    const parsed = generateBolSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }

    // Guard: refuse to generate a BOL until the shipment carries enough detail
    // to produce a legally-sufficient document (shipper/consignee set, orders
    // attached, and every line item describing the goods with a piece count and
    // weight). The BOL metadata is captured immutably at generation time, so
    // generating before this data exists produces a permanently incomplete
    // document. `evaluateBolReadiness` is the single source of truth shared
    // with the frontend button.
    const readiness = await evaluateBolReadiness(prisma, req.orgId!, parsed.data.shipmentId);
    if (!readiness) {
      reply.code(404);
      return { data: null, error: 'Shipment not found' };
    }
    if (!readiness.ready) {
      reply.code(400);
      return {
        data: null,
        error: `Cannot generate BOL: ${readiness.missing.join('; ')}.`,
      };
    }

    try {
      const result = await docService.generateBOL(req.orgId!, parsed.data.shipmentId, parsed.data.templateId, req.user?.sub);
      reply.code(201);
      return { data: result, error: null };
    } catch (err: any) {
      reply.code(generationErrorStatus(err, 500));
      return { data: null, error: err.message };
    }
  });

  // Readiness check that drives the "Generate BOL" button's enabled/greyed
  // state. Returns whether the shipment carries enough detail for a valid BOL
  // and, if not, the list of missing requirements to show the user.
  server.get('/api/v1/documents/bol-readiness/:shipmentId', {
    schema: {
      description: 'Whether a shipment carries enough detail (shipper/consignee, attached orders, and per-line goods description + quantity + weight) to generate a legally-sufficient Bill of Lading. Drives the greyed-out state of the Generate BOL button.',
      tags: ['Document Generation'],
      params: {
        type: 'object',
        required: ['shipmentId'],
        properties: { shipmentId: { type: 'string', format: 'uuid' } },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            data: {
              type: 'object',
              properties: {
                ready: { type: 'boolean' },
                missing: { type: 'array', items: { type: 'string' } },
                orderCount: { type: 'integer' },
                lineItemCount: { type: 'integer' },
              },
            },
            error: { type: 'object', nullable: true },
          },
        },
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { shipmentId } = req.params as { shipmentId: string };
    const readiness = await evaluateBolReadiness(prisma, req.orgId!, shipmentId);
    if (!readiness) {
      reply.code(404);
      return { data: null, error: 'Shipment not found' };
    }
    return { data: readiness, error: null };
  });

  server.post('/api/v1/documents/generate/labels', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Generate shipping labels PDF for an order. Creates one label per trackable unit.',
      tags: ['Document Generation'],
      body: {
        type: 'object',
        required: ['orderId'],
        properties: {
          orderId: { type: 'string', format: 'uuid', description: 'Order with trackable units to label' },
          templateId: { type: 'string', format: 'uuid', description: 'Custom template ID' },
        },
      },
      response: {
        201: { type: 'object', properties: { data: generatedResult, error: { type: 'object', nullable: true } } },
        400: errorResponse,
        404: errorResponse,
        500: errorResponse,
      },
    },
  }, async (req, reply) => {
    const parsed = generateLabelsSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }

    try {
      const result = await docService.generateLabels(req.orgId!, parsed.data.orderId, parsed.data.templateId, req.user?.sub);
      reply.code(201);
      return { data: result, error: null };
    } catch (err: any) {
      reply.code(generationErrorStatus(err, 500));
      return { data: null, error: err.message };
    }
  });

  server.post('/api/v1/documents/generate/customs', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Generate a customs/commercial invoice PDF for a shipment. HS code, country of origin, and declared value are populated from order line items where set, with a blank fill-in line otherwise.',
      tags: ['Document Generation'],
      body: {
        type: 'object',
        required: ['shipmentId'],
        properties: {
          shipmentId: { type: 'string', format: 'uuid', description: 'Shipment for customs form' },
          templateId: { type: 'string', format: 'uuid', description: 'Custom template ID' },
        },
      },
      response: {
        201: { type: 'object', properties: { data: generatedResult, error: { type: 'object', nullable: true } } },
        400: errorResponse,
        404: errorResponse,
        500: errorResponse,
      },
    },
  }, async (req, reply) => {
    const parsed = generateCustomsSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }

    // Same readiness gate as the BOL route (#150): a customs declaration
    // needs the shipper/consignee and a complete goods description just as
    // much as a BOL does, so it shares evaluateBolReadiness rather than
    // duplicating the check. Without this, a shipment with no cargo detail
    // silently produced a customs form that was all blank fill-in lines.
    const readiness = await evaluateBolReadiness(prisma, req.orgId!, parsed.data.shipmentId);
    if (!readiness) {
      reply.code(404);
      return { data: null, error: 'Shipment not found' };
    }
    if (!readiness.ready) {
      reply.code(400);
      return { data: null, error: `Cannot generate customs form: ${readiness.missing.join('; ')}.` };
    }

    try {
      const result = await docService.generateCustomsForm(req.orgId!, parsed.data.shipmentId, parsed.data.templateId, req.user?.sub);
      reply.code(201);
      return { data: result, error: null };
    } catch (err: any) {
      reply.code(generationErrorStatus(err, 500));
      return { data: null, error: err.message };
    }
  });

  // Generate rate confirmation (broker: carrier-facing document showing agreed cost rate)
  server.post('/api/v1/documents/rate-confirmation', {
    preHandler: requirePermission('rate_confirmation:generate'),
    schema: {
      description: 'Generate a rate confirmation PDF for a shipment (carrier-facing, hides customer sell rate)',
      tags: ['Documents'],
      body: {
        type: 'object',
        required: ['shipmentId'],
        properties: {
          shipmentId: { type: 'string' },
        },
      },
    },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { shipmentId } = (req as any).body;
    try {
      const result = await docService.generateRateConfirmation(req.orgId!, shipmentId, req.user?.sub);
      reply.code(201);
      return { data: result, error: null };
    } catch (err: any) {
      reply.code(generationErrorStatus(err, 400));
      return { data: null, error: err.message };
    }
  });

  // ── Async generation variants ─────────────────────────────────────────
  // These return 202 + a correlationId immediately and let a background
  // worker render the PDF. Clients poll
  // GET /api/v1/documents/jobs/:correlationId for completion.

  const asyncResponse = {
    202: {
      type: 'object',
      properties: {
        data: {
          type: 'object',
          properties: {
            correlationId: { type: 'string', format: 'uuid' },
            jobId: { type: 'string' },
            statusUrl: { type: 'string' },
          },
        },
        error: { type: 'object', nullable: true },
      },
    },
    503: errorResponse,
  } as const;

  server.post('/api/v1/documents/generate/bol/async', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Enqueue an async BOL generation. Returns immediately with a correlationId; poll /api/v1/documents/jobs/:correlationId.',
      tags: ['Document Generation'],
      body: {
        type: 'object',
        required: ['shipmentId'],
        properties: {
          shipmentId: { type: 'string', format: 'uuid' },
          templateId: { type: 'string', format: 'uuid' },
        },
      },
      response: asyncResponse,
    },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!queueAdapter) {
      reply.code(503);
      return { data: null, error: 'Async document generation is not available' };
    }
    const parsed = generateBolSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }
    // Same readiness gate as the sync route — never enqueue a BOL job for a
    // shipment that lacks the legally-required cargo detail.
    const readiness = await evaluateBolReadiness(prisma, req.orgId!, parsed.data.shipmentId);
    if (!readiness) {
      reply.code(404);
      return { data: null, error: 'Shipment not found' };
    }
    if (!readiness.ready) {
      reply.code(400);
      return { data: null, error: `Cannot generate BOL: ${readiness.missing.join('; ')}.` };
    }
    const { correlationId, jobId } = await enqueueGeneration('bol', parsed.data.shipmentId, parsed.data.templateId, req);
    reply.code(202);
    return { data: { correlationId, jobId, statusUrl: `/api/v1/documents/jobs/${correlationId}` }, error: null };
  });

  server.post('/api/v1/documents/generate/labels/async', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Enqueue an async label sheet generation. See /bol/async for the polling pattern.',
      tags: ['Document Generation'],
      body: {
        type: 'object',
        required: ['orderId'],
        properties: {
          orderId: { type: 'string', format: 'uuid' },
          templateId: { type: 'string', format: 'uuid' },
        },
      },
      response: asyncResponse,
    },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!queueAdapter) {
      reply.code(503);
      return { data: null, error: 'Async document generation is not available' };
    }
    const parsed = generateLabelsSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }
    const { correlationId, jobId } = await enqueueGeneration('labels', parsed.data.orderId, parsed.data.templateId, req);
    reply.code(202);
    return { data: { correlationId, jobId, statusUrl: `/api/v1/documents/jobs/${correlationId}` }, error: null };
  });

  server.post('/api/v1/documents/generate/customs/async', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Enqueue an async customs form generation. See /bol/async for the polling pattern.',
      tags: ['Document Generation'],
      body: {
        type: 'object',
        required: ['shipmentId'],
        properties: {
          shipmentId: { type: 'string', format: 'uuid' },
          templateId: { type: 'string', format: 'uuid' },
        },
      },
      response: asyncResponse,
    },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!queueAdapter) {
      reply.code(503);
      return { data: null, error: 'Async document generation is not available' };
    }
    const parsed = generateCustomsSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { data: null, error: parsed.error.issues.map(i => i.message).join('. ') };
    }
    // Same readiness gate as the sync route — never enqueue a customs form
    // job for a shipment that lacks the goods detail needed to declare it.
    const readiness = await evaluateBolReadiness(prisma, req.orgId!, parsed.data.shipmentId);
    if (!readiness) {
      reply.code(404);
      return { data: null, error: 'Shipment not found' };
    }
    if (!readiness.ready) {
      reply.code(400);
      return { data: null, error: `Cannot generate customs form: ${readiness.missing.join('; ')}.` };
    }
    const { correlationId, jobId } = await enqueueGeneration('customs', parsed.data.shipmentId, parsed.data.templateId, req);
    reply.code(202);
    return { data: { correlationId, jobId, statusUrl: `/api/v1/documents/jobs/${correlationId}` }, error: null };
  });

  server.post('/api/v1/documents/rate-confirmation/async', {
    preHandler: requirePermission('rate_confirmation:generate'),
    schema: {
      description: 'Enqueue an async rate-confirmation generation. See /bol/async for the polling pattern.',
      tags: ['Documents'],
      body: {
        type: 'object',
        required: ['shipmentId'],
        properties: { shipmentId: { type: 'string', format: 'uuid' } },
      },
      response: asyncResponse,
    },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!queueAdapter) {
      reply.code(503);
      return { data: null, error: 'Async document generation is not available' };
    }
    const { shipmentId } = (req as any).body as { shipmentId: string };
    if (!shipmentId) {
      reply.code(400);
      return { data: null, error: 'shipmentId is required' };
    }
    const { correlationId, jobId } = await enqueueGeneration('rate_confirmation', shipmentId, undefined, req);
    reply.code(202);
    return { data: { correlationId, jobId, statusUrl: `/api/v1/documents/jobs/${correlationId}` }, error: null };
  });

  // Status endpoint: looks up the GeneratedDocument by metadata.correlationId.
  // pg-boss native job state is checked as a fallback for "still queued"
  // / "active" / "failed" reporting before the document exists.
  server.get<{ Params: { correlationId: string } }>('/api/v1/documents/jobs/:correlationId', {
    schema: {
      description: 'Poll for an async document generation job by correlationId. Returns the GeneratedDocument when ready.',
      tags: ['Document Generation'],
      params: { type: 'object', properties: { correlationId: { type: 'string', format: 'uuid' } } },
    },
  }, async (req) => {
    const doc = await docRepo.findByCorrelationId(req.orgId!, req.params.correlationId);

    if (doc) {
      return { data: { status: 'completed', document: doc }, error: null };
    }

    // No document yet — caller can keep polling. We don't expose pg-boss
    // job IDs here because the correlationId is the public handle.
    return { data: { status: 'pending', document: null }, error: null };
  });

  // ── Generated Documents ───────────────────────────────────────────────

  server.get('/api/v1/documents', {
    schema: {
      description: 'List generated documents with optional filters. Returns metadata only (no binary content).',
      tags: ['Generated Documents'],
      querystring: {
        type: 'object',
        properties: {
          shipmentId: { type: 'string', format: 'uuid', description: 'Filter by shipment' },
          orderId: { type: 'string', format: 'uuid', description: 'Filter by order' },
          documentType: { type: 'string', enum: ['bol', 'label', 'customs', 'daily_report', 'attachment'], description: 'Filter by document type' },
        },
      },
      response: {
        200: { type: 'object', properties: { data: { type: 'array', items: documentMetaObject }, error: { type: 'object', nullable: true } } },
      },
    },
  }, async (req) => {
    const { shipmentId, orderId, documentType } = req.query as {
      shipmentId?: string;
      orderId?: string;
      documentType?: string;
    };

    const docs = await docRepo.findAll(req.orgId!, { shipmentId, orderId, documentType });
    return { data: docs, error: null };
  });

  // Upload a file into the documents registry. Stored as documentType "attachment"; optional
  // entity ids link it to a shipment, order, carrier or customer of the caller's organisation.
  server.post('/api/v1/documents/upload', {
    preHandler: requirePermission('documents:generate'),
    schema: {
      description: 'Upload a document file (PDF, image, spreadsheet, ...) into the documents registry. Send as multipart/form-data with field "file"; optional fields "shipmentId", "orderId", "carrierId", "customerId" and "notes". Maximum size: 50 MB.',
      tags: ['Generated Documents'],
      consumes: ['multipart/form-data'],
      response: {
        201: { type: 'object', properties: { data: documentMetaObject, error: { type: 'object', nullable: true } } },
        400: errorResponse,
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    // Consume every part in order: @fastify/multipart fills the field map as the stream is
    // parsed, so reading fields after req.file() can miss fields sent after the file part.
    let filePart: { filename?: string; mimetype?: string } | null = null;
    let fileBuffer: Buffer | null = null;
    const fields: Record<string, string> = {};
    try {
      for await (const part of req.parts()) {
        if (part.type === 'file') {
          if (!filePart) {
            filePart = part;
            fileBuffer = await part.toBuffer();
          } else {
            part.file.resume();
          }
        } else {
          fields[part.fieldname] = String(part.value ?? '').trim();
        }
      }
    } catch (err: any) {
      reply.code(400);
      return { data: null, error: err?.message || 'Could not read the uploaded file' };
    }

    if (!filePart || !fileBuffer) {
      reply.code(400);
      return { data: null, error: 'No file uploaded. Send multipart form with field "file".' };
    }
    if (fileBuffer.length > MAX_UPLOAD_SIZE) {
      reply.code(400);
      return { data: null, error: `File too large. Maximum size is ${MAX_UPLOAD_SIZE / 1024 / 1024} MB.` };
    }

    const fieldValue = (name: string): string | undefined => {
      const value = fields[name]?.trim();
      return value ? value : undefined;
    };

    const associations = uploadAssociationsSchema.safeParse({
      shipmentId: fieldValue('shipmentId'),
      orderId: fieldValue('orderId'),
      carrierId: fieldValue('carrierId'),
      customerId: fieldValue('customerId'),
    });
    if (!associations.success) {
      reply.code(400);
      return { data: null, error: associations.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('. ') };
    }

    const orgId = req.orgId!;
    const { shipmentId, orderId, carrierId, customerId } = associations.data;
    const missing = await findMissingAssociation(prisma, orgId, { shipmentId, orderId, carrierId, customerId });
    if (missing) {
      reply.code(404);
      return { data: null, error: `${missing} not found` };
    }

    // Strip path segments and characters that would break the Content-Disposition header the
    // download route builds from this name.
    const fileName = (filePart.filename || 'document')
      .split(/[\\/]/)
      .pop()!
      .replace(/[\r\n"]/g, '_')
      .trim()
      .slice(0, 200) || 'document';
    const mimeType = filePart.mimetype || 'application/octet-stream';
    const storageKey = `files/${crypto.randomUUID()}`;
    await storageProvider.store(storageKey, fileBuffer, {
      'content-type': mimeType,
      'original-filename': fileName,
    });

    const retentionExpiresAt = new Date();
    retentionExpiresAt.setFullYear(retentionExpiresAt.getFullYear() + 10);
    const notes = fieldValue('notes');

    const created = await docRepo.create({
      orgId,
      documentType: 'attachment',
      fileName,
      mimeType,
      fileSize: fileBuffer.length,
      storageKey,
      storageBackend: process.env.S3_ENDPOINT && process.env.S3_BUCKET ? 's3' : 'database',
      ...(shipmentId ? { shipmentId } : {}),
      ...(orderId ? { orderId } : {}),
      ...(carrierId ? { carrierId } : {}),
      ...(customerId ? { customerId } : {}),
      generatedBy: req.user?.sub ?? undefined,
      notes: notes ?? undefined,
      retentionExpiresAt,
    });

    const { fileContent: _fileContent, ...metadata } = created;
    reply.code(201);
    return { data: metadata, error: null };
  });

  server.get('/api/v1/documents/:id', {
    schema: {
      description: 'Get document metadata by ID. Does not include the binary file content — use /download for that.',
      tags: ['Generated Documents'],
      params: idParam,
      response: {
        200: { type: 'object', properties: { data: documentMetaObject, error: { type: 'object', nullable: true } } },
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const doc = await docRepo.findById(req.orgId!, id);
    if (!doc) {
      reply.code(404);
      return { data: null, error: 'Document not found' };
    }

    // Return metadata only (no binary content)
    const { fileContent, ...metadata } = doc;
    return { data: metadata, error: null };
  });

  server.get('/api/v1/documents/:id/download', {
    schema: {
      description: 'Download a generated document file. Retrieves from S3 or database depending on storage backend. Returns the binary file with appropriate Content-Type and Content-Disposition headers.',
      tags: ['Generated Documents'],
      params: idParam,
      response: {
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const doc = await docRepo.findById(req.orgId!, id);
    if (!doc) {
      reply.code(404);
      return { data: null, error: 'Document not found' };
    }

    let content: Buffer;
    if (doc.storageKey && storageProvider) {
      // Retrieve from storage provider (S3/MinIO or DatabaseBinaryStorage)
      content = await storageProvider.retrieve(doc.storageKey);
    } else if (doc.fileContent) {
      // Legacy: inline DB storage (no storageKey)
      content = doc.fileContent;
    } else {
      reply.code(404);
      return { data: null, error: 'Document content not found' };
    }

    reply.header('Content-Type', doc.mimeType);
    reply.header('Content-Disposition', `attachment; filename="${doc.fileName}"`);
    reply.header('Content-Length', content.length);
    return reply.send(content);
  });

  server.delete('/api/v1/documents/:id', {
    schema: {
      description: 'Delete a generated document. Removes both the database record and the stored file from S3/storage.',
      tags: ['Generated Documents'],
      params: idParam,
      response: {
        200: { type: 'object', properties: { data: { type: 'object', properties: { message: { type: 'string' } } }, error: { type: 'object', nullable: true } } },
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const doc = await docRepo.findById(req.orgId!, id);
    if (!doc) {
      reply.code(404);
      return { data: null, error: 'Document not found' };
    }

    // Clean up external storage if applicable
    if (doc.storageKey) {
      try { await storageProvider.delete(doc.storageKey); } catch { /* best effort */ }
    }

    await docRepo.delete(req.orgId!, id);
    return { data: { message: 'Document deleted' }, error: null };
  });
}
