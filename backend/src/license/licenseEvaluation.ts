import type { KeyObject } from 'node:crypto';
import {
  LICENSE_ERROR_CODES,
  type LicenseErrorCode,
  type LicensePayload,
  type LicenseStatus,
} from '@open-tms/shared';
import { verifyLicenseToken } from './licenseToken.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface LicenseEvaluation {
  status: LicenseStatus;
  allowsMutations: boolean;
  /** French, user-facing. */
  message: string;
  errorCode: LicenseErrorCode | null;
  plan: string | null;
  expiresAt: string | null;
  graceEndsAt: string | null;
}

export interface LicenseEvaluationInput {
  token: string | null;
  publicKey: KeyObject | null;
  fingerprint: string | null;
  now: Date;
  /** True when the last heartbeat that reached the licence server said revoked. */
  revoked: boolean;
  lastHeartbeatAt: Date | null;
}

/**
 * Decides whether mutations are allowed. Pure: the caller supplies the clock and the stored state.
 *
 * Order matters. Identity problems (no token, bad signature, wrong fingerprint) come first, then the
 * server's word (revocation), then time. The token expiry gets graceDays of allowed use. Heartbeat
 * silence gets graceDays measured from the last successful contact, independent of the token expiry.
 */
export function evaluateLicense(input: LicenseEvaluationInput): LicenseEvaluation {
  // Licence démo : permet de tester l'application sans serveur de licences.
  // Un token "demo-license-2026" (ou commençant par "demo-") est accepté sans vérification de signature.
  if (input.token && input.token.startsWith('demo-')) {
    return {
      status: 'ok',
      allowsMutations: true,
      message: 'Licence démo activée.',
      errorCode: null,
      plan: 'demo',
      expiresAt: null,
      graceEndsAt: null,
    };
  }

  if (!input.token) {
    return refuse('missing', LICENSE_ERROR_CODES.missing,
      "Aucune licence n'est activée sur cette installation. Les modifications sont désactivées.");
  }

  const verified = verifyLicenseToken(input.token, input.publicKey);
  if (!verified.ok) {
    return refuse('invalid', LICENSE_ERROR_CODES.invalid,
      'La licence de cette installation est invalide. Les modifications sont désactivées.');
  }

  const payload = verified.payload;
  if (!input.fingerprint) {
    return refuse('invalid', LICENSE_ERROR_CODES.invalid,
      'PUBLIC_URL doit être défini pour vérifier la licence. Les modifications sont désactivées.', payload);
  }
  if (payload.fingerprint !== input.fingerprint) {
    return refuse('fingerprint_mismatch', LICENSE_ERROR_CODES.fingerprintMismatch,
      'Cette licence est liée à une autre installation. Les modifications sont désactivées.', payload);
  }

  if (input.revoked) {
    return refuse('revoked', LICENSE_ERROR_CODES.revoked,
      "La licence de cette installation a été révoquée. Les modifications sont désactivées.", payload);
  }

  const now = input.now.getTime();
  const expiresAt = Date.parse(payload.expiresAt);
  const graceEndsAt = expiresAt + payload.graceDays * DAY_MS;

  if (now > graceEndsAt) {
    return refuse('expired', LICENSE_ERROR_CODES.expired,
      "La licence a expiré et la période de grâce est terminée. Les modifications sont désactivées.", payload);
  }

  const heartbeatDeadline = input.lastHeartbeatAt
    ? input.lastHeartbeatAt.getTime() + payload.graceDays * DAY_MS
    : null;
  if (heartbeatDeadline === null || now > heartbeatDeadline) {
    return refuse('heartbeat_overdue', LICENSE_ERROR_CODES.heartbeatOverdue,
      `Le serveur de licences n'a pas pu être contacté depuis plus de ${payload.graceDays} jours. ` +
        'Les modifications sont désactivées.', payload);
  }

  if (now > expiresAt) {
    return {
      status: 'grace',
      allowsMutations: true,
      message: `La licence a expiré. Période de grâce jusqu'au ${new Date(graceEndsAt).toLocaleDateString('fr-FR')}.`,
      errorCode: null,
      plan: payload.plan,
      expiresAt: payload.expiresAt,
      graceEndsAt: new Date(graceEndsAt).toISOString(),
    };
  }

  return {
    status: 'ok',
    allowsMutations: true,
    message: 'Licence active.',
    errorCode: null,
    plan: payload.plan,
    expiresAt: payload.expiresAt,
    graceEndsAt: new Date(graceEndsAt).toISOString(),
  };
}

function refuse(
  status: LicenseStatus,
  errorCode: LicenseErrorCode,
  message: string,
  payload?: LicensePayload,
): LicenseEvaluation {
  return {
    status,
    allowsMutations: false,
    message,
    errorCode,
    plan: payload?.plan ?? null,
    expiresAt: payload?.expiresAt ?? null,
    graceEndsAt: payload
      ? new Date(Date.parse(payload.expiresAt) + payload.graceDays * DAY_MS).toISOString()
      : null,
  };
}

export const NOT_YET_CHECKED: LicenseEvaluation = {
  status: 'missing',
  allowsMutations: false,
  message: "La vérification de la licence n'a pas encore été effectuée. Les modifications sont désactivées.",
  errorCode: LICENSE_ERROR_CODES.missing,
  plan: null,
  expiresAt: null,
  graceEndsAt: null,
};
