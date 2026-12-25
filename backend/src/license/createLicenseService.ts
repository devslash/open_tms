import type { PrismaClient } from '@prisma/client';
import { LicenseStateRepository } from '../repositories/LicenseStateRepository.js';
import { HttpLicenseServerClient } from './licenseServerClient.js';
import { LicenseService, type LicenseLogger } from './LicenseService.js';
import { parseLicensePublicKey } from './licenseToken.js';

/**
 * Environment:
 *   LICENSE_PUBLIC_KEY  raw Ed25519 public key (base64), printed by the key generation script
 *   LICENSE_SERVER_URL  base URL of the license server, e.g. https://licences.example.com
 *   PUBLIC_URL          the instance's public URL; its host is part of the fingerprint
 */
export function createLicenseService(prisma: PrismaClient): LicenseService {
  const serverUrl = process.env.LICENSE_SERVER_URL?.trim();
  return new LicenseService({
    repository: new LicenseStateRepository(prisma),
    client: serverUrl ? new HttpLicenseServerClient(serverUrl.replace(/\/+$/, '')) : null,
    publicKey: parseLicensePublicKey(process.env.LICENSE_PUBLIC_KEY),
    publicUrl: process.env.PUBLIC_URL?.trim() || null,
    log: consoleLicenseLogger,
  });
}

const consoleLicenseLogger: LicenseLogger = {
  info: (data, message) => console.info(`[License] ${message}`, data),
  warn: (data, message) => console.warn(`[License] ${message}`, data),
  error: (data, message) => console.error(`[License] ${message}`, data),
};
