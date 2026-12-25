/**
 * Generates the Ed25519 signing key. Run on the license server VPS, as root, never on a
 * development machine: the private key must exist only on the host that signs.
 *
 *   LICENSE_PRIVATE_KEY_FILE=/etc/open-tms/license/signing.key npm -w license-server run keygen
 *
 * Prints the public key only. The private key is written to the file, with mode 0600, and is never
 * printed, logged or copied anywhere else.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { generateSigningKey, writeSigningKeyFile } from '../crypto/signingKey.js';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const target = process.env.LICENSE_PRIVATE_KEY_FILE?.trim();
if (!target) {
  fail('LICENSE_PRIVATE_KEY_FILE doit indiquer un chemin hors du dépôt, lisible par le compte du service uniquement.');
}
if (process.platform === 'win32') {
  fail("Génération refusée sur Windows : cette opération doit être lancée sur le VPS Linux, où le fichier peut être restreint à root.");
}

const resolved = path.resolve(target);
const repoRoot = path.resolve(process.cwd());
if (resolved.startsWith(repoRoot + path.sep)) {
  fail("Le fichier de clé ne doit pas être situé à l'intérieur du dépôt.");
}
if (existsSync(resolved)) {
  fail("Un fichier existe déjà à ce chemin. Aucune clé n'a été générée ni écrasée. Pour une rotation, voir docs/LICENCE.md.");
}

const { privateKey, publicKeyBase64 } = generateSigningKey();
writeSigningKeyFile(resolved, privateKey);

console.log('Clé de signature générée. La clé privée est écrite dans le fichier indiqué (mode 0600) et n\'est jamais affichée.');
console.log('Clé publique à reporter dans LICENSE_PUBLIC_KEY (backend et image Docker) :');
console.log(publicKeyBase64);
