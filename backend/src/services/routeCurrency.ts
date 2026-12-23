/**
 * Currency of a trip, driven by its route.
 *
 * The client bills a trip in the currency of where it departs: a trailer
 * leaving Europe for Morocco is priced in EUR, a trip leaving Morocco in MAD.
 * When the origin is unknown, the destination decides. The invoice may still be
 * issued in another currency with an exchange rate.
 */

const EUROPE = new Set([
  'FR', 'ES', 'BE', 'NL', 'IT', 'PT', 'DE', 'GB', 'IE', 'LU', 'CH', 'AT', 'PL', 'CZ', 'SK', 'SI', 'DK', 'SE', 'NO', 'FI', 'GR', 'HU', 'RO', 'HR',
]);

export function currencyForRoute(originCountry?: string | null, destinationCountry?: string | null): string | undefined {
  const origin = originCountry?.toUpperCase();
  const destination = destinationCountry?.toUpperCase();
  if (origin === 'MA') return 'MAD';
  if (origin && EUROPE.has(origin)) return 'EUR';
  if (destination === 'MA') return 'MAD';
  if (destination && EUROPE.has(destination)) return 'EUR';
  return undefined;
}
