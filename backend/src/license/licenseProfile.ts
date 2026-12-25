// Replaced at bundle time by backend/scripts/build.ts (esbuild `define`). Kept undefined when the
// source runs directly (tsx, tests), where the BUILD_PROFILE environment variable applies.
declare const __BUILD_PROFILE__: string | undefined;

/**
 * The single switch for licence enforcement. A demo bundle folds to `false`; a client bundle folds
 * to `true`, so the runtime environment cannot turn enforcement off on a client image. Only source
 * runs read BUILD_PROFILE, and they fail closed (enforced unless the value is literally `demo`).
 */
export function isLicenceEnforced(): boolean {
  const profile = typeof __BUILD_PROFILE__ === 'undefined'
    ? process.env.BUILD_PROFILE
    : __BUILD_PROFILE__;
  return profile?.trim().toLowerCase() !== 'demo';
}
