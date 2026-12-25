/**
 * Bundles the backend for one build profile into dist/ (see src/config/buildProfile.ts).
 *
 *   BUILD_PROFILE=client (default)  npm -w backend run build
 *   BUILD_PROFILE=demo              npm -w backend run build
 *
 * Why a bundler and not `tsc`: the demo routes are registered from routes/modules/core.ts, so a
 * client build has to drop that registration and the seed modules behind it, not only the files.
 * esbuild folds the compile-time profile and removes the unreachable import(). tsc would keep the
 * import and the modules it references. Type-checking stays with `tsc --noEmit` (see package.json).
 *
 * Every dependency stays external (node_modules is shipped with the image), so the output is
 * only the application code. Tests and tooling are not entry points and are never emitted.
 */

import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import { BUILD_PROFILES, resolveBuildProfile, type BuildProfile } from '../src/config/buildProfile.ts';

const profile: BuildProfile = resolveBuildProfile(process.env.BUILD_PROFILE);

// Runs in every profile: the API, the worker and the operational maintenance scripts.
const SHARED_ENTRIES = [
  'src/index.ts',
  'src/worker.ts',
  'src/scripts/bootstrap-admin.ts',
  'src/scripts/backfill-read-models.ts',
  'src/scripts/backfill-shipment-service-level.ts',
  'src/scripts/backfill-shipment-timeline.ts',
  'src/scripts/encrypt-carrier-credentials.ts',
  'src/scripts/remove-retired-queues.ts',
  'src/scripts/replay-webhook.ts',
];

// Demo only: seed data, demo fixtures and their credentials.
const DEMO_ENTRIES = [
  'src/scripts/comprehensive-seed.ts',
  'src/scripts/moroccan-demo-seed.ts',
  'src/scripts/seed-fake-lane-route.ts',
  'src/scripts/seed-fake-tender-bids.ts',
  'src/scripts/simulate.ts',
  'src/scripts/archive-non-emea-demo-data.ts',
];

const entryPoints = profile === 'demo' ? [...SHARED_ENTRIES, ...DEMO_ENTRIES] : SHARED_ENTRIES;

await rm('dist', { recursive: true, force: true });

await build({
  entryPoints,
  outdir: 'dist',
  outbase: 'src',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  packages: 'external',
  minifySyntax: true,
  legalComments: 'none',
  sourcemap: false,
  define: { __BUILD_PROFILE__: JSON.stringify(profile) },
  logLevel: 'warning',
});

console.log(`[build] backend profile=${profile} entries=${entryPoints.length} (profiles: ${BUILD_PROFILES.join(', ')})`);
