export interface LicenseServerConfig {
  databaseUrl: string;
  privateKeyFile: string;
  /** Optional. When set, the server refuses to start unless the loaded private key matches it. */
  publicKeyBase64: string | null;
  host: string;
  port: number;
  trustProxy: boolean;
}

/**
 * Reads the server configuration from the environment. Missing required values throw at boot, which
 * is the intended failure: a licence server that cannot sign or store must not start.
 */
export function loadConfig(env: NodeJS.ProcessEnv): LicenseServerConfig {
  const databaseUrl = env.LICENSE_DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('LICENSE_DATABASE_URL est requis.');

  const privateKeyFile = env.LICENSE_PRIVATE_KEY_FILE?.trim();
  if (!privateKeyFile) throw new Error('LICENSE_PRIVATE_KEY_FILE est requis.');

  const port = Number(env.PORT ?? 3100);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT doit être un port valide.');

  return {
    databaseUrl,
    privateKeyFile,
    publicKeyBase64: env.LICENSE_PUBLIC_KEY?.trim() || null,
    // Loopback by default: the server sits behind a reverse proxy on the same host.
    host: env.LICENSE_HOST?.trim() || '127.0.0.1',
    port,
    trustProxy: env.LICENSE_TRUST_PROXY === 'true',
  };
}
