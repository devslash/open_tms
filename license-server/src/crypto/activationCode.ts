import { createHash, randomBytes } from 'node:crypto';

/**
 * Crockford base32: no I, L, O or U, so a code read aloud or copied from a PDF is hard to mistype.
 * 32 characters from 32 random bytes is 160 bits, and 32 divides 256, so the mapping is unbiased.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 32;
const GROUP_SIZE = 4;

export function generateActivationCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  const groups: string[] = [];
  let group = '';
  for (const byte of bytes) {
    group += ALPHABET[byte % ALPHABET.length];
    if (group.length === GROUP_SIZE) {
      groups.push(group);
      group = '';
    }
  }
  return groups.join('-');
}

/**
 * Canonical form used for hashing: case, separators and the usual Crockford look-alikes are folded
 * so that a code typed by hand matches the one generated.
 */
export function normalizeActivationCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

/**
 * Plain SHA-256 is enough here: the code carries 160 bits of randomness, so there is nothing to
 * brute-force that a slow hash would protect. The database never holds the code itself.
 */
export function hashActivationCode(code: string): string {
  return createHash('sha256').update(normalizeActivationCode(code), 'utf8').digest('hex');
}
