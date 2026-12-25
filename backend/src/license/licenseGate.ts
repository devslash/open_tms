import type { FastifyInstance } from 'fastify';
import type { LicenseEvaluation } from './licenseEvaluation.js';
import { isLicenceEnforced } from './licenseProfile.js';

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Routes that stay reachable without a valid licence, matched on the route template (not the raw
 * URL) so that no path trick can slip past. Login and password routes must work so an administrator
 * can sign in and reach the activation screen; health must stay up for monitoring.
 */
export const LICENSE_EXEMPT_ROUTES: ReadonlySet<string> = new Set([
  '/health',
  '/api/v1/license/activate',
  '/api/v1/auth/login',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/change-password',
  '/api/v1/auth/logout',
  '/api/v1/carrier-portal/login',
  '/api/v1/carrier-portal/change-password',
  '/api/v1/customer-portal/login',
  '/api/v1/customer-portal/change-password',
  '/api/v1/share/:token/authenticate',
]);

/**
 * Refuses POST, PUT, PATCH and DELETE while the licence does not allow mutations. Reads stay open,
 * so a lapsed instance can still be inspected and its licence status shown. Must be registered on
 * the root instance before any route, so that every route below it inherits the hook.
 */
export function registerLicenseGate(
  server: FastifyInstance,
  currentEvaluation: () => LicenseEvaluation,
): void {
  server.addHook('onRequest', async (req, reply) => {
    if (!isLicenceEnforced()) return;
    if (READ_METHODS.has(req.method)) return;

    const route = req.routeOptions.url;
    if (!route || LICENSE_EXEMPT_ROUTES.has(route)) return;

    const evaluation = currentEvaluation();
    if (evaluation.allowsMutations) return;

    return reply.code(403).send({
      data: null,
      error: evaluation.message,
      code: evaluation.errorCode,
    });
  });
}
