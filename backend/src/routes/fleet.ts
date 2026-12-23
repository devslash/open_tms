import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { IFleetRepository } from '../repositories/FleetRepository.js';
import { container, TOKENS } from '../di/index.js';
import { ICommandBus } from '../commands/CommandBus.js';
import { CREATE_TRAILER } from '../commands/trailers/CreateTrailerCommand.js';
import { UPDATE_TRAILER } from '../commands/trailers/UpdateTrailerCommand.js';
import { ARCHIVE_TRAILER } from '../commands/trailers/ArchiveTrailerCommand.js';
import { CREATE_VEHICLE_DOCUMENT } from '../commands/vehicleDocuments/CreateVehicleDocumentCommand.js';
import { DELETE_VEHICLE_DOCUMENT } from '../commands/vehicleDocuments/DeleteVehicleDocumentCommand.js';
import { registerOrgScope } from '../auth/orgScopeMiddleware.js';
import { guardWrites } from '../auth/guardWrites.js';

const trailerBody = z.object({
  plate: z.string().min(1),
  type: z.string().optional(),
  carrierId: z.string().nullable().optional(),
  capacityKg: z.number().int().positive().nullable().optional(),
});

const trailerUpdateBody = trailerBody.partial();

const documentBody = z.object({
  type: z.string().min(1),
  expiresAt: z.string().min(1),
  vehicleId: z.string().nullable().optional(),
  trailerId: z.string().nullable().optional(),
  fileUrl: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function fleetRoutes(server: FastifyInstance) {
  await registerOrgScope(server);
  server.addHook('preHandler', guardWrites('fleet'));

  const repo = container.resolve<IFleetRepository>(TOKENS.IFleetRepository);
  const commandBus = container.resolve<ICommandBus>(TOKENS.ICommandBus);

  // ── Reads ──────────────────────────────────────────────────────────────
  server.get('/api/v1/fleet/vehicles', {
    schema: { tags: ['Fleet'], summary: 'List trucks for this org' },
  }, async (req: FastifyRequest) => {
    return { data: await repo.vehicles(req.orgId!), error: null };
  });

  server.get('/api/v1/fleet/drivers', {
    schema: { tags: ['Fleet'], summary: 'List drivers for this org' },
  }, async (req: FastifyRequest) => {
    return { data: await repo.drivers(req.orgId!), error: null };
  });

  server.get('/api/v1/fleet/trailers', {
    schema: { tags: ['Fleet'], summary: 'List trailers for this org' },
  }, async (req: FastifyRequest) => {
    return { data: await repo.trailers(req.orgId!), error: null };
  });

  server.get('/api/v1/fleet/documents', {
    schema: { tags: ['Fleet'], summary: 'List vehicle and trailer documents' },
  }, async (req: FastifyRequest) => {
    return { data: await repo.documents(req.orgId!), error: null };
  });

  // ── Trailer writes ─────────────────────────────────────────────────────
  server.post('/api/v1/fleet/trailers', {
    schema: { tags: ['Fleet'], summary: 'Create a trailer' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = trailerBody.parse((req as any).body);
    const result = await commandBus.dispatch({
      type: CREATE_TRAILER,
      orgId: req.orgId!,
      actorId: (req as any).user?.id ?? null,
      payload: body,
      metadata: { correlationId: randomUUID(), source: 'api' },
    });
    if (!result.success) {
      reply.code(400);
      return { data: null, error: result.error };
    }
    return reply.code(201).send({ data: result.data, error: null });
  });

  server.put('/api/v1/fleet/trailers/:id', {
    schema: { tags: ['Fleet'], summary: 'Update a trailer' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const body = trailerUpdateBody.parse((req as any).body);
    const result = await commandBus.dispatch({
      type: UPDATE_TRAILER,
      orgId: req.orgId!,
      actorId: (req as any).user?.id ?? null,
      payload: { id, ...body },
      metadata: { correlationId: randomUUID(), source: 'api' },
    });
    if (!result.success) {
      reply.code(result.error?.includes('not found') ? 404 : 400);
      return { data: null, error: result.error };
    }
    return { data: result.data, error: null };
  });

  server.delete('/api/v1/fleet/trailers/:id', {
    schema: { tags: ['Fleet'], summary: 'Archive a trailer' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const result = await commandBus.dispatch({
      type: ARCHIVE_TRAILER,
      orgId: req.orgId!,
      actorId: (req as any).user?.id ?? null,
      payload: { id },
      metadata: { correlationId: randomUUID(), source: 'api' },
    });
    if (!result.success) {
      reply.code(result.error?.includes('not found') ? 404 : 400);
      return { data: null, error: result.error };
    }
    return { data: result.data, error: null };
  });

  // ── Document writes ───────────────────────────────────────────────────
  server.post('/api/v1/fleet/documents', {
    schema: { tags: ['Fleet'], summary: 'Attach a document with an expiry date' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = documentBody.parse((req as any).body);
    const result = await commandBus.dispatch({
      type: CREATE_VEHICLE_DOCUMENT,
      orgId: req.orgId!,
      actorId: (req as any).user?.id ?? null,
      payload: body,
      metadata: { correlationId: randomUUID(), source: 'api' },
    });
    if (!result.success) {
      reply.code(400);
      return { data: null, error: result.error };
    }
    return reply.code(201).send({ data: result.data, error: null });
  });

  server.delete('/api/v1/fleet/documents/:id', {
    schema: { tags: ['Fleet'], summary: 'Delete a vehicle document' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const result = await commandBus.dispatch({
      type: DELETE_VEHICLE_DOCUMENT,
      orgId: req.orgId!,
      actorId: (req as any).user?.id ?? null,
      payload: { id },
      metadata: { correlationId: randomUUID(), source: 'api' },
    });
    if (!result.success) {
      reply.code(result.error?.includes('not found') ? 404 : 400);
      return { data: null, error: result.error };
    }
    return { data: result.data, error: null };
  });
}
