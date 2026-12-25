import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { container, TOKENS } from '../di/index.js';
import { requirePermission } from '../middleware/jwtAuth.js';
import type { LicenseService } from '../license/LicenseService.js';
import type { LicenseEvaluation } from '../license/licenseEvaluation.js';

interface ActivateBody {
  code: string;
}

function statusView(evaluation: LicenseEvaluation) {
  return {
    status: evaluation.status,
    allowsMutations: evaluation.allowsMutations,
    message: evaluation.message,
    errorCode: evaluation.errorCode,
    plan: evaluation.plan,
    expiresAt: evaluation.expiresAt,
    graceEndsAt: evaluation.graceEndsAt,
  };
}

export async function licenseRoutes(server: FastifyInstance) {
  const licenseService = container.resolve<LicenseService>(TOKENS.ILicenseService);

  server.get('/api/v1/license/status', {
    schema: {
      tags: ['License'],
      summary: 'État de la licence de cette installation',
    },
  }, async () => ({ data: statusView(licenseService.current()), error: null }));

  server.post<{ Body: ActivateBody }>('/api/v1/license/activate', {
    schema: {
      tags: ['License'],
      summary: 'Activer la licence avec le code à usage unique fourni',
      body: {
        type: 'object',
        required: ['code'],
        additionalProperties: false,
        properties: {
          code: { type: 'string', minLength: 8, maxLength: 64, pattern: '^[A-Za-z0-9 -]+$' },
        },
      },
    },
    preHandler: [requirePermission('license:write')],
  }, async (req: FastifyRequest<{ Body: ActivateBody }>, reply: FastifyReply) => {
    const outcome = await licenseService.activate(req.body.code);
    switch (outcome.kind) {
      case 'activated':
        return { data: statusView(outcome.evaluation), error: null };
      case 'invalid_code':
        reply.code(404);
        return { data: null, error: "Code d'activation invalide." };
      case 'conflict':
        reply.code(409);
        return { data: null, error: 'Ce code est déjà utilisé par une autre installation.' };
      case 'unavailable':
        reply.code(502);
        return { data: null, error: 'Le serveur de licences est injoignable. Réessayez plus tard.' };
      case 'not_configured':
        reply.code(503);
        return { data: null, error: `Activation impossible : ${outcome.missing} n'est pas configuré sur cette installation.` };
    }
  });
}
