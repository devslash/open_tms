import { FastifyInstance } from 'fastify';
import { randomUUID } from 'crypto';
import { container } from '../di/container.js';
import { TOKENS } from '../di/tokens.js';
import { ATTACHABLE_ENTITY_TYPES, AttachableEntityType, IAttachmentRepository } from '../repositories/AttachmentRepository.js';
import { IBinaryStorageProvider } from '../storage/IBinaryStorageProvider.js';
import { requirePermission } from '../middleware/jwtAuth.js';

const VALID_ENTITY_TYPES: readonly string[] = ATTACHABLE_ENTITY_TYPES;
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// Allowlist des MIME types autorisés à l'upload. Réduit la surface d'attaque
// (fichiers exécutables, scripts, archives potentiellement dangereuses).
const ALLOWED_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/csv',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

function sniffMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.length >= 6 && buffer.toString('ascii', 0, 6).startsWith('GIF8')) return 'image/gif';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) return 'application/zip';
  return null;
}

function isMimeCompatible(claimed: string, sniffed: string | null): boolean {
  if (!sniffed) {
    return claimed === 'text/plain'
      || claimed === 'text/csv'
      || claimed === 'application/msword'
      || claimed === 'application/vnd.ms-excel';
  }
  if (claimed === sniffed) return true;
  if (sniffed === 'application/zip') {
    return claimed === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      || claimed === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  return false;
}

function sanitizeFileName(fileName: string): string {
  // Supprime les caractères dangereux pour Content-Disposition et les chemins.
  return fileName
    .replace(/["\\\r\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim() || 'document';
}

const attachmentObject = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    entityType: { type: 'string', enum: VALID_ENTITY_TYPES },
    entityId: { type: 'string', format: 'uuid' },
    fileName: { type: 'string' },
    mimeType: { type: 'string' },
    fileSize: { type: 'integer' },
    storageBackend: { type: 'string', enum: ['s3', 'database'] },
    uploadedBy: { type: 'string', nullable: true },
    description: { type: 'string', nullable: true },
    retentionExpiresAt: { type: 'string', format: 'date-time', nullable: true, description: 'Retention expiry date (default: 10 years from upload)' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
} as const;

const errorResponse = {
  type: 'object',
  properties: {
    data: { type: 'object', nullable: true },
    error: { type: 'string' },
  },
} as const;

export async function attachmentRoutes(server: FastifyInstance) {
  // Reads/downloads remain available to authenticated org users; mutations require an existing doc permission.
  server.addHook('preHandler', async (req, reply) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;
    await requirePermission('documents:generate')(req, reply);
  });
  const attachmentRepo = container.resolve<IAttachmentRepository>(TOKENS.IAttachmentRepository);
  const storageProvider = container.resolve<IBinaryStorageProvider>(TOKENS.IBinaryStorageProvider);
  const storageBackend = process.env.S3_ENDPOINT && process.env.S3_BUCKET ? 's3' : 'database';

  // GET /api/v1/attachments?entityType=X&entityId=Y
  server.get('/api/v1/attachments', {
    schema: {
      description: 'List file attachments for a specific entity. Both entityType and entityId are required.',
      tags: ['Attachments'],
      querystring: {
        type: 'object',
        required: ['entityType', 'entityId'],
        properties: {
          entityType: { type: 'string', enum: VALID_ENTITY_TYPES, description: 'Entity type to list attachments for' },
          entityId: { type: 'string', format: 'uuid', description: 'Entity ID to list attachments for' },
        },
      },
      response: {
        200: {
          description: 'List of attachments',
          type: 'object',
          properties: {
            data: { type: 'array', items: attachmentObject },
            error: { type: 'object', nullable: true },
          },
        },
        400: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { entityType, entityId } = req.query as { entityType?: string; entityId?: string };

    if (!entityType || !entityId) {
      reply.code(400);
      return { data: null, error: 'entityType and entityId are required' };
    }

    if (!VALID_ENTITY_TYPES.includes(entityType)) {
      reply.code(400);
      return { data: null, error: `entityType must be one of: ${VALID_ENTITY_TYPES.join(', ')}` };
    }

    const attachments = await attachmentRepo.findByEntity(req.orgId!, entityType, entityId);
    return { data: attachments, error: null };
  });

  // POST /api/v1/attachments — multipart upload
  server.post('/api/v1/attachments', {
    schema: {
      description: 'Upload a file attachment to an entity. Send as multipart/form-data with fields: file (the file), entityType, entityId, and optionally description. Maximum file size: 50 MB.',
      tags: ['Attachments'],
      consumes: ['multipart/form-data'],
      response: {
        201: {
          description: 'Attachment created',
          type: 'object',
          properties: {
            data: attachmentObject,
            error: { type: 'object', nullable: true },
          },
        },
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

    const entityType = fields.entityType || undefined;
    const entityId = fields.entityId || undefined;
    const description = fields.description || undefined;

    if (!entityType || !entityId) {
      reply.code(400);
      return { data: null, error: 'entityType and entityId are required fields' };
    }

    if (!VALID_ENTITY_TYPES.includes(entityType)) {
      reply.code(400);
      return { data: null, error: `entityType must be one of: ${VALID_ENTITY_TYPES.join(', ')}` };
    }

    if (!(await attachmentRepo.entityExists(req.orgId!, entityType as AttachableEntityType, entityId))) {
      reply.code(404);
      return { data: null, error: 'Entity not found' };
    }

    if (fileBuffer.length > MAX_FILE_SIZE) {
      reply.code(400);
      return { data: null, error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024} MB.` };
    }

    const fileName = sanitizeFileName(filePart.filename || 'document');
    const mimeType = filePart.mimetype || 'application/octet-stream';

    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      reply.code(400);
      return { data: null, error: `Type de fichier non autorisé : ${mimeType}. Types acceptés : ${ALLOWED_MIME_TYPES.join(', ')}.` };
    }

    const sniffedMime = sniffMimeType(fileBuffer);
    if (!isMimeCompatible(mimeType, sniffedMime)) {
      reply.code(400);
      return { data: null, error: 'Le contenu du fichier ne correspond pas au type déclaré.' };
    }
    // Opaque storage key — no entity info, filenames, or customer data in the path.
    // The original filename is stored in the DB and served via Content-Disposition only.
    const storageKey = `files/${randomUUID()}`;

    // Default retention: 10 years from now
    const retentionExpiresAt = new Date();
    retentionExpiresAt.setFullYear(retentionExpiresAt.getFullYear() + 10);

    // Store in S3 or database
    await storageProvider.store(storageKey, fileBuffer, {
      'content-type': mimeType,
      'original-filename': fileName,
    });

    // Create attachment record
    const attachment = await attachmentRepo.create({
      orgId: req.orgId!,
      entityType,
      entityId,
      fileName,
      mimeType,
      fileSize: fileBuffer.length,
      storageKey,
      storageBackend,
      description,
      retentionExpiresAt,
    });

    reply.code(201);
    return { data: attachment, error: null };
  });

  // GET /api/v1/attachments/:id/download
  server.get('/api/v1/attachments/:id/download', {
    schema: {
      description: 'Download an attachment file. Returns the binary file with appropriate Content-Type and Content-Disposition headers.',
      tags: ['Attachments'],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid', description: 'Attachment ID' },
        },
      },
      response: {
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const attachment = await attachmentRepo.findById(id, req.orgId!);
    if (!attachment) {
      reply.code(404);
      return { data: null, error: 'Attachment not found' };
    }

    const content = await storageProvider.retrieve(attachment.storageKey);
    reply.header('Content-Type', attachment.mimeType);
    reply.header('Content-Disposition', `attachment; filename="${sanitizeFileName(attachment.fileName)}"`);
    reply.header('Content-Length', content.length);
    return reply.send(content);
  });

  // DELETE /api/v1/attachments/:id
  server.delete('/api/v1/attachments/:id', {
    schema: {
      description: 'Delete an attachment. Removes both the database record and the stored file.',
      tags: ['Attachments'],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid', description: 'Attachment ID' },
        },
      },
      response: {
        200: {
          description: 'Attachment deleted',
          type: 'object',
          properties: {
            data: { type: 'object', properties: { message: { type: 'string' } } },
            error: { type: 'object', nullable: true },
          },
        },
        404: errorResponse,
      },
    },
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const attachment = await attachmentRepo.findById(id, req.orgId!);
    if (!attachment) {
      reply.code(404);
      return { data: null, error: 'Attachment not found' };
    }

    // Delete from storage backend
    try {
      await storageProvider.delete(attachment.storageKey);
    } catch {
      // Storage deletion failure shouldn't prevent DB cleanup
    }

    // Delete DB record
    await attachmentRepo.delete(id, req.orgId!);
    return { data: { message: 'Attachment deleted' }, error: null };
  });
}
