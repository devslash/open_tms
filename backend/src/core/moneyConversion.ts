const RATE_SCALE = 1_000_000;

export function normalizeCurrencyCode(value: string): string {
  const currency = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error(`Invalid currency code: ${value}`);
  }
  return currency;
}

function roundedDivide(numerator: bigint, denominator: bigint): bigint {
  const half = denominator / 2n;
  return numerator >= 0n
    ? (numerator + half) / denominator
    : (numerator - half) / denominator;
}

/** Converts integer cents with a six-decimal rate and rounds once to the target cent. */
export function convertAmountCents(amountCents: number, rate: number): number {
  if (!Number.isSafeInteger(amountCents)) {
    throw new Error('Amount in cents must be a safe integer');
  }
  if (!Number.isFinite(rate) || rate <= 0 || rate > 999_999.999999) {
    throw new Error('Exchange rate must be positive and fit six decimal places');
  }

  const rateMicros = Math.round(rate * RATE_SCALE);
  if (!Number.isSafeInteger(rateMicros) || rateMicros <= 0) {
    throw new Error('Exchange rate is outside the supported range');
  }

  const converted = roundedDivide(
    BigInt(amountCents) * BigInt(rateMicros),
    BigInt(RATE_SCALE),
  );
  const result = Number(converted);
  if (!Number.isSafeInteger(result)) {
    throw new Error('Converted amount exceeds the supported integer-cent range');
  }
  return result;
}

/** Calculates a percentage of an integer-cent amount, to the nearest cent. */
export function calculatePercentCents(amountCents: number, percent: number): number {
  if (!Number.isSafeInteger(amountCents)) {
    throw new Error('Amount in cents must be a safe integer');
  }
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error('Percentage must be between 0 and 100');
  }

  const basisPoints = Math.round(percent * 100);
  const result = Number(roundedDivide(
    BigInt(amountCents) * BigInt(basisPoints),
    10_000n,
  ));
  if (!Number.isSafeInteger(result)) {
    throw new Error('Calculated amount exceeds the supported integer-cent range');
  }
  return result;
}
