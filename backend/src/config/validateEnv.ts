const MIN_SECRET_LENGTH = 32;

const WEAK_SECRET_PATTERNS = [
  'change-me',
  'changeme',
  'changez-moi',
  'default',
  'password',
  'secret',
  'dev-only',
  'open-tms-dev-secret',
];

function isWeakSecret(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (normalized.length < MIN_SECRET_LENGTH) return true;
  return WEAK_SECRET_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`[config] Missing required environment variable: ${name}`);
  }
  return value.trim();
}

export function validateProductionEnv(): void {
  if (process.env.NODE_ENV !== 'production') return;

  const errors: string[] = [];

  for (const name of ['JWT_SECRET', 'CREDENTIALS_ENCRYPTION_KEY'] as const) {
    const value = process.env[name];
    if (!value || !value.trim()) {
      errors.push(`${name} is required in production`);
      continue;
    }
    if (isWeakSecret(value)) {
      errors.push(`${name} is too weak or looks like a placeholder (min ${MIN_SECRET_LENGTH} chars, no default values)`);
    }
  }

  const cors = process.env.CORS_ORIGINS?.trim();
  if (!cors) {
    errors.push('CORS_ORIGINS is required in production');
  } else if (cors.includes('*')) {
    errors.push('CORS_ORIGINS must not contain "*" in production');
  }

  const publicUrl = process.env.PUBLIC_URL?.trim();
  if (!publicUrl) {
    errors.push('PUBLIC_URL is required in production');
  }

  // DATABASE_URL is required for the app to function at all.
  requireEnv('DATABASE_URL');

  if (errors.length > 0) {
    throw new Error(`[config] Invalid production configuration:\n- ${errors.join('\n- ')}`);
  }
}
