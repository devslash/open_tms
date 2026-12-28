import {
  calculatePercentCents,
  convertAmountCents,
  normalizeCurrencyCode,
} from '../../core/moneyConversion.js';

describe('currency and integer-cent conversion', () => {
  it('normalizes valid ISO currency codes', () => {
    expect(normalizeCurrencyCode(' eur ')).toBe('EUR');
  });

  it.each(['EU', 'EURO', '1AD', ''])('rejects invalid currency codes: %s', (value) => {
    expect(() => normalizeCurrencyCode(value)).toThrow('Invalid currency code');
  });

  it('converts the sample invoice amount EUR 100 at 10.70 to MAD 1,070', () => {
    expect(convertAmountCents(10_000, 10.7)).toBe(107_000);
  });

  it('rounds FX once to the nearest target cent and handles negative adjustments symmetrically', () => {
    expect(convertAmountCents(1, 1.5)).toBe(2);
    expect(convertAmountCents(-1, 1.5)).toBe(-2);
  });

  it('rejects invalid exchange rates and unsafe amounts', () => {
    expect(() => convertAmountCents(100, 0)).toThrow('Exchange rate');
    expect(() => convertAmountCents(Number.MAX_SAFE_INTEGER + 1, 1)).toThrow('safe integer');
  });

  it('calculates tax in integer cents', () => {
    expect(calculatePercentCents(107_000, 20)).toBe(21_400);
    expect(calculatePercentCents(1, 50)).toBe(1);
  });
});
