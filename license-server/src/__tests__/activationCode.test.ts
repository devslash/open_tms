import { generateActivationCode, hashActivationCode, normalizeActivationCode } from '../crypto/activationCode';

describe('activation codes', () => {
  it('generates 8 groups of 4 Crockford base32 characters', () => {
    const code = generateActivationCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){7}$/);
  });

  it('generates a different code each time', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateActivationCode()));
    expect(codes.size).toBe(50);
  });

  it('folds case, separators and whitespace when normalising', () => {
    expect(normalizeActivationCode(' abcd-efgh jk ')).toBe('ABCDEFGHJK');
  });

  it('maps the Crockford look-alikes O to 0 and I or L to 1', () => {
    expect(normalizeActivationCode('O0IL1')).toBe('00111');
  });

  it('hashes equivalent spellings of a code to the same value', () => {
    expect(hashActivationCode('abcd-efgh-jkmn'))
      .toBe(hashActivationCode('ABCD EFGH JKMN'));
  });

  it('never returns the code itself, only a 64-character hex digest', () => {
    const code = generateActivationCode();
    const hash = hashActivationCode(code);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(code.replace(/-/g, '').slice(0, 8));
  });

  it('produces different hashes for different codes', () => {
    expect(hashActivationCode(generateActivationCode())).not.toBe(hashActivationCode(generateActivationCode()));
  });
});
