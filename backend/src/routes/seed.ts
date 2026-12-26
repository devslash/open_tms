import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { seedSystemRoles } from '../auth/seedRoles.js';
import { DevSeedResetRepository } from '../repositories/DevSeedResetRepository.js';
import { seedMoroccanDemoDataset } from '../scripts/demo/moroccanDemoDataset.js';

export async function seedRoutes(server: FastifyInstance) {
  const devSeedRepo = new DevSeedResetRepository(server.prisma);

  // Block seed routes in production to prevent accidental data loss
  if (process.env.NODE_ENV === 'production') {
    server.post('/api/v1/seed/roles', async (_req: FastifyRequest, reply: FastifyReply) => {
      reply.code(403);
      return { data: null, error: 'Seed routes are disabled in production' };
    });
    server.post('/api/v1/seed', async (_req: FastifyRequest, reply: FastifyReply) => {
      reply.code(403);
      return { data: null, error: 'Seed routes are disabled in production' };
    });
    return;
  }

  // Seed system roles (idempotent - safe to call on every startup)
  server.post('/api/v1/seed/roles', async (_req: FastifyRequest, _reply: FastifyReply) => {
    const result = await seedSystemRoles(server.prisma);
    return { data: result, error: null };
  });

  // Seed data endpoint: same Morocco and Europe dataset as comprehensive-seed.ts
  server.post('/api/v1/seed', async (_req: FastifyRequest, reply: FastifyReply) => {
    try {
      // Clear existing data: walks the live FK graph rather than a
      // hand-maintained deleteMany chain, so a newly added dependent table
      // is picked up automatically instead of 500ing on the next seed (#251).
      await devSeedRepo.resetSeedTables();

      // Deliberate exception to the no-inline-findFirst rule (#117). Seeding has no caller
      // tenant and is meant to populate the sole development organisation; the endpoint is 403'd
      // in production above. It throws rather than inventing an org if none exists.
      const seedOrg = await server.prisma.organization.findFirst({ select: { id: true } });
      if (!seedOrg) {
        throw new Error('No Organization row exists - run migrations before seeding');
      }

      const counts = await seedMoroccanDemoDataset(server.prisma, seedOrg.id);

      reply.code(201);
      return {
        data: { message: 'Database seeded successfully', ...counts },
        error: null,
      };
    } catch (error) {
      console.error('Seed error:', error);
      reply.code(500);
      return { data: null, error: `Failed to seed database: ${(error as Error).message}` };
    }
  });
}
