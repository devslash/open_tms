import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { PERMISSIONS, SYSTEM_ROLES } from '../auth/permissions.js';
import { requirePermission } from '../middleware/jwtAuth.js';
import { seedSystemRoles } from '../auth/seedRoles.js';

export async function roleRoutes(server: FastifyInstance) {

  // List all roles
  server.get('/api/v1/roles', {
    schema: {
      tags: ['Roles & Permissions'],
      summary: 'List all roles with their permissions',
    },
    preHandler: requirePermission('roles:read'),
  }, async (req: FastifyRequest) => {
    // Roles are shared by every tenant, so only this tenant's assignments are counted.
    const roles = await server.prisma.role.findMany({
      include: {
        _count: { select: { users: { where: { user: { organizationId: req.orgId! } } } } },
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return { data: roles, error: null };
  });

  // Get available permissions catalog
  server.get('/api/v1/roles/permissions', {
    schema: {
      tags: ['Roles & Permissions'],
      summary: 'Get the full catalog of available permissions',
    },
    preHandler: requirePermission('roles:read'),
  }, async () => {
    return { data: PERMISSIONS, error: null };
  });

  // Get a single role
  server.get('/api/v1/roles/:id', {
    schema: {
      tags: ['Roles & Permissions'],
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    },
    preHandler: requirePermission('roles:read'),
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const orgId = req.orgId!;
    const role = await server.prisma.role.findUnique({
      where: { id },
      include: {
        users: {
          where: { user: { organizationId: orgId } },
          include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
        },
      },
    });
    if (!role) { reply.code(404); return { data: null, error: 'Role not found' }; }
    // System roles are shared; custom roles are owned by their creating tenant.
    if (!role.isSystem && role.createdByOrgId && role.createdByOrgId !== orgId) {
      reply.code(404);
      return { data: null, error: 'Role not found' };
    }
    return { data: role, error: null };
  });

  // Create a custom role
  server.post('/api/v1/roles', {
    schema: {
      tags: ['Roles & Permissions'],
      summary: 'Create a custom role',
      body: {
        type: 'object',
        required: ['name', 'permissions'],
        properties: {
          name: { type: 'string', minLength: 1 },
          description: { type: 'string' },
          permissions: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    preHandler: requirePermission('roles:write'),
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = z.object({
      name: z.string().min(1).max(50),
      description: z.string().optional(),
      permissions: z.array(z.string()),
    }).parse((req as any).body);

    const orgId = req.orgId!;
    // Role names are unique globally; scope the conflict check to this tenant
    // so two orgs can reuse the same name without colliding.
    const existing = await server.prisma.role.findFirst({
      where: { name: body.name, createdByOrgId: orgId },
    });
    if (existing) {
      reply.code(409);
      return { data: null, error: `Role "${body.name}" already exists` };
    }

    const role = await server.prisma.role.create({
      data: {
        name: body.name,
        description: body.description,
        permissions: body.permissions,
        isSystem: false,
        createdByOrgId: orgId,
      },
    });

    reply.code(201);
    return { data: role, error: null };
  });

  // Update a role's permissions
  server.put('/api/v1/roles/:id', {
    schema: {
      tags: ['Roles & Permissions'],
      body: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          permissions: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    preHandler: requirePermission('roles:write'),
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const orgId = req.orgId!;
    const body = z.object({
      description: z.string().optional(),
      permissions: z.array(z.string()).optional(),
    }).parse(req.body);

    const role = await server.prisma.role.findUnique({ where: { id } });
    if (!role) { reply.code(404); return { data: null, error: 'Role not found' }; }
    if (role.isSystem) {
      // seedSystemRoles() re-syncs system roles from code on every boot,
      // so an edit here would silently revert. Refuse loudly instead.
      reply.code(400);
      return { data: null, error: 'System roles are managed in code and cannot be edited. Create a custom role instead.' };
    }
    // Only the tenant that created a custom role may modify it.
    if (!role.createdByOrgId || role.createdByOrgId !== orgId) {
      reply.code(404);
      return { data: null, error: 'Role not found' };
    }

    const updated = await server.prisma.role.update({ where: { id }, data: body });
    return { data: updated, error: null };
  });

  // Delete a custom role (system roles cannot be deleted)
  server.delete('/api/v1/roles/:id', {
    schema: { tags: ['Roles & Permissions'] },
    preHandler: requirePermission('roles:write'),
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const orgId = req.orgId!;
    const role = await server.prisma.role.findUnique({ where: { id } });
    if (!role) { reply.code(404); return { data: null, error: 'Role not found' }; }
    if (role.isSystem) { reply.code(400); return { data: null, error: 'System roles cannot be deleted' }; }
    // Only the tenant that created a custom role may delete it.
    if (!role.createdByOrgId || role.createdByOrgId !== orgId) {
      reply.code(404);
      return { data: null, error: 'Role not found' };
    }

    await server.prisma.role.delete({ where: { id } });
    return { data: { deleted: true }, error: null };
  });

  // Assign a role to a user
  server.post('/api/v1/roles/:roleId/users/:userId', {
    schema: {
      tags: ['Roles & Permissions'],
      summary: 'Assign a role to a user',
    },
    preHandler: requirePermission('roles:write'),
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { roleId, userId } = req.params as { roleId: string; userId: string };
    const orgId = req.orgId!;

    const [role, user] = await Promise.all([
      server.prisma.role.findUnique({ where: { id: roleId } }),
      server.prisma.user.findUnique({ where: { id: userId, organizationId: orgId } }),
    ]);

    if (!role) { reply.code(404); return { data: null, error: 'Role not found' }; }
    if (!user) { reply.code(404); return { data: null, error: 'User not found' }; }
    // A user can only be assigned a system role or a role owned by their own tenant.
    if (!role.isSystem && (!role.createdByOrgId || role.createdByOrgId !== orgId)) {
      reply.code(404);
      return { data: null, error: 'Role not found' };
    }

    const existing = await server.prisma.userRole.findUnique({
      where: { userId_roleId: { userId, roleId }, user: { organizationId: orgId } },
    });
    if (existing) return { data: existing, error: null };

    const userRole = await server.prisma.userRole.create({
      data: { userId, roleId },
    });

    reply.code(201);
    return { data: userRole, error: null };
  });

  // Remove a role from a user
  server.delete('/api/v1/roles/:roleId/users/:userId', {
    schema: { tags: ['Roles & Permissions'] },
    preHandler: requirePermission('roles:write'),
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { roleId, userId } = req.params as { roleId: string; userId: string };

    const organizationId = req.orgId!;
    const existing = await server.prisma.userRole.findUnique({
      where: { userId_roleId: { userId, roleId }, user: { organizationId } },
    });
    if (!existing) { reply.code(404); return { data: null, error: 'User does not have this role' }; }

    await server.prisma.userRole.delete({ where: { id: existing.id, user: { organizationId } } });
    return { data: { deleted: true }, error: null };
  });

  // Seed system roles (idempotent)
  server.post('/api/v1/roles/seed', {
    schema: {
      tags: ['Roles & Permissions'],
      summary: 'Seed or update system roles (idempotent)',
    },
    preHandler: requirePermission('roles:write'),
  }, async () => {
    const result = await seedSystemRoles(server.prisma);
    return { data: result, error: null };
  });
}
