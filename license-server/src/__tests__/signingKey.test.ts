import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateSigningKey, loadSigningKeyFile, rawPublicKeyBase64, writeSigningKeyFile } from '../crypto/signingKey';
import { createPublicKey } from 'node:crypto';

const posixOnly = process.platform === 'win32' ? it.skip : it;

describe('signing key', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'license-key-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('generates an Ed25519 key whose raw public key is 32 bytes', () => {
    const { privateKey, publicKeyBase64 } = generateSigningKey();
    expect(Buffer.from(publicKeyBase64, 'base64')).toHaveLength(32);
    expect(rawPublicKeyBase64(privateKey)).toBe(publicKeyBase64);
  });

  it('writes the private key to the given file and can load it back', () => {
    const { privateKey, publicKeyBase64 } = generateSigningKey();
    const file = path.join(dir, 'signing.key');
    writeSigningKeyFile(file, privateKey);
    const loaded = loadSigningKeyFile(file);
    expect(rawPublicKeyBase64(loaded)).toBe(publicKeyBase64);
    expect(createPublicKey(loaded).asymmetricKeyType).toBe('ed25519');
  });

  it('never overwrites an existing key file', () => {
    const file = path.join(dir, 'signing.key');
    writeFileSync(file, 'existing');
    const { privateKey } = generateSigningKey();
    expect(() => writeSigningKeyFile(file, privateKey)).toThrow();
  });

  it('refuses to load a key file that does not exist', () => {
    expect(() => loadSigningKeyFile(path.join(dir, 'missing.key'))).toThrow('introuvable');
  });

  posixOnly('refuses to load a key file readable by group or others', () => {
    const { privateKey } = generateSigningKey();
    const file = path.join(dir, 'signing.key');
    writeSigningKeyFile(file, privateKey);
    chmodSync(file, 0o644);
    expect(() => loadSigningKeyFile(file)).toThrow('Permissions refusées');
  });

  posixOnly('loads a key file restricted to its owner', () => {
    const { privateKey } = generateSigningKey();
    const file = path.join(dir, 'signing.key');
    writeSigningKeyFile(file, privateKey);
    chmodSync(file, 0o600);
    expect(() => loadSigningKeyFile(file)).not.toThrow();
  });
});
