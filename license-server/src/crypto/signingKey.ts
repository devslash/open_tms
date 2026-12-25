import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createPrivateKey, createPublicKey, generateKeyPairSync, type KeyObject } from 'node:crypto';

const SPKI_ED25519_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export interface GeneratedSigningKey {
  privateKey: KeyObject;
  /** Raw 32-byte Ed25519 public key, base64. The only value that leaves the VPS. */
  publicKeyBase64: string;
}

export function generateSigningKey(): GeneratedSigningKey {
  const pair = generateKeyPairSync('ed25519');
  return { privateKey: pair.privateKey, publicKeyBase64: rawPublicKeyBase64(pair.privateKey) };
}

export function rawPublicKeyBase64(privateKey: KeyObject): string {
  const spki = createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
  return spki.subarray(SPKI_ED25519_PREFIX.length).toString('base64');
}

/**
 * Writes the private key as PKCS#8 PEM. The file must not exist already, and it is created with
 * mode 0600. The key is never printed and never copied anywhere else.
 */
export function writeSigningKeyFile(path: string, privateKey: KeyObject): void {
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  writeFileSync(path, pem, { flag: 'wx', mode: 0o600 });
}

/**
 * Loads the signing key for the server. On POSIX it refuses a file readable or writable by group or
 * others, or owned by another user, so a misconfigured key file stops the server instead of leaking.
 */
export function loadSigningKeyFile(path: string): KeyObject {
  if (!existsSync(path)) {
    throw new Error(`Fichier de clé de signature introuvable : ${path}`);
  }
  if (process.platform !== 'win32') {
    const stats = statSync(path);
    const ownedByCurrentUser = typeof process.getuid === 'function' && stats.uid === process.getuid();
    if ((stats.mode & 0o077) !== 0 || !ownedByCurrentUser) {
      throw new Error(`Permissions refusées sur ${path} : le fichier doit être en 0600 et appartenir au compte du service.`);
    }
  }
  return createPrivateKey(readFileSync(path, 'utf8'));
}
