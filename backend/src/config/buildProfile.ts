/**
 * Build profile: which product surface this build contains.
 *
 * - `client` (default): the image shipped to client instances. Demo seed routes, demo data
 *   scripts and their demo credentials are not part of the bundle at all.
 * - `demo`: the full demo image, with the seed routes and the demo scripts.
 *
 * The profile is compiled in by `backend/scripts/build.ts` (esbuild `define` of
 * `__BUILD_PROFILE__`), so a built image ignores the BUILD_PROFILE environment variable. The
 * variable is only read when the source runs without the bundler (`tsx`, tests), where it
 * defaults to `client`.
 *
 * Read the profile from this module. The gate on a demo-only module must be written as
 * `typeof __BUILD_PROFILE__ === 'undefined' ? BUILD_PROFILE : __BUILD_PROFILE__` in the module
 * that imports the demo code (see routes/modules/core.ts): esbuild drops an unreachable import
 * only when the define is visible in that module, not through another module's constant.
 */

export const BUILD_PROFILES = ['client', 'demo'] as const;

export type BuildProfile = (typeof BUILD_PROFILES)[number];

export function resolveBuildProfile(raw: string | undefined): BuildProfile {
  const value = raw?.trim() || 'client';
  if ((BUILD_PROFILES as readonly string[]).includes(value)) return value as BuildProfile;
  throw new Error(`BUILD_PROFILE invalide: "${value}" (attendu: ${BUILD_PROFILES.join(' | ')})`);
}

export const BUILD_PROFILE: BuildProfile = resolveBuildProfile(process.env.BUILD_PROFILE);
