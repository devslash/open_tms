import type { KeyObject } from 'node:crypto';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import type { ILicenseRepository } from './repositories/LicenseRepository.js';
import { ActivationService } from './services/ActivationService.js';
import { HeartbeatService } from './services/HeartbeatService.js';

export interface BuildServerOptions {
  repository: ILicenseRepository;
  privateKey: KeyObject;
  trustProxy?: boolean;
  logger?: boolean;
  clock?: () => Date;
}

const ACTIVATE_LIMIT = { max: 10, timeWindow: '1 minute' };
const HEARTBEAT_LIMIT = { max: 120, timeWindow: '1 minute' };
// Spaces are allowed because a code is often pasted in groups; normalisation removes them.
const CODE_PATTERN = '^[A-Za-z0-9 -]+$';
const FINGERPRINT_PATTERN = '^[0-9a-f]{64}$';

/**
 * HTTP surface of the licence server. Two endpoints an instance calls, plus a health check.
 * Admin work is done through the local CLI, not over HTTP, so there is no admin route to expose.
 */
export async function buildServer(options: BuildServerOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? true,
    trustProxy: options.trustProxy ?? false,
    bodyLimit: 16 * 1024,
  });

  await app.register(rateLimit, { global: false });

  app.addHook('onSend', async (_req, reply) => {
    reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('Cache-Control', 'no-store');
  });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    if (err.validation) {
      return reply.code(400).send({ data: null, error: 'Requête invalide.' });
    }
    if (err.statusCode === 429) {
      return reply.code(429).send({ data: null, error: 'Trop de requêtes. Réessayez plus tard.' });
    }
    req.log.error({ errorName: err.name }, 'Erreur interne du serveur de licences');
    return reply.code(500).send({ data: null, error: 'Erreur interne.' });
  });

  const activation = new ActivationService(options.repository, options.privateKey, options.clock);
  const heartbeat = new HeartbeatService(options.repository, options.privateKey, options.clock);

  app.get('/health', async () => ({ data: { status: 'ok' }, error: null }));

  app.post<{ Body: { code: string; fingerprint: string } }>('/v1/activate', {
    config: { rateLimit: ACTIVATE_LIMIT },
    schema: {
      body: {
        type: 'object',
        required: ['code', 'fingerprint'],
        additionalProperties: false,
        properties: {
          code: { type: 'string', minLength: 8, maxLength: 64, pattern: CODE_PATTERN },
          fingerprint: { type: 'string', pattern: FINGERPRINT_PATTERN },
        },
      },
    },
  }, async (req, reply) => {
    const result = await activation.activate(req.body.code, req.body.fingerprint);
    switch (result.kind) {
      case 'activated':
        return { data: { token: result.token }, error: null };
      case 'invalid':
        reply.code(404);
        return { data: null, error: "Code d'activation invalide." };
      case 'conflict':
        reply.code(409);
        return { data: null, error: 'Ce code est déjà lié à une autre installation.' };
    }
  });

  app.post<{ Body: { token: string } }>('/v1/heartbeat', {
    config: { rateLimit: HEARTBEAT_LIMIT },
    schema: {
      body: {
        type: 'object',
        required: ['token'],
        additionalProperties: false,
        properties: {
          token: { type: 'string', minLength: 16, maxLength: 8192 },
        },
      },
    },
  }, async (req, reply) => {
    const result = await heartbeat.heartbeat(req.body.token);
    if (result.kind === 'invalid_token') {
      reply.code(403);
      return { data: null, error: 'Jeton de licence invalide.' };
    }
    return {
      data: { status: result.status, token: result.token, expiresAt: result.expiresAt },
      error: null,
    };
  });

  return app;
}
