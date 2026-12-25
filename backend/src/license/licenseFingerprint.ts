import { createHash } from 'node:crypto';

/**
 * The instance fingerprint sent on activation. The random instance secret is generated once and
 * kept in the instance database, so the fingerprint survives restarts but not a database rebuild.
 * Mixing in the PUBLIC_URL host ties the licence to the domain the instance is served from.
 */
export function computeFingerprint(instanceSecret: string, publicUrl: string): string {
  const host = new URL(publicUrl).host.toLowerCase();
  return createHash('sha256').update(instanceSecret).update('\n').update(host).digest('hex');
}

export function generateInstanceSecret(randomBytes: (size: number) => Buffer): string {
  return randomBytes(32).toString('base64');
}
