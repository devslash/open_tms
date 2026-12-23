/**
 * Moroccan VAT withholding (RAS TVA, LF 2026 art. 50-25) and RAS IS.
 *
 * Banks, insurers and large clients withhold part of the VAT on B2B services
 * from 1 July 2026: 75 % when the supplier's tax certificate is valid, 100 %
 * otherwise. Fees, commissions and intellectual/technical services also carry
 * a 5 % RAS IS on the pre-tax amount.
 *
 * Rates are never hardcoded on an invoice: this module is the single place
 * that decides them, and the invoice stores the result for audit.
 */

export const RAS_START_DATE = new Date('2026-07-01T00:00:00.000Z');

/** Service natures that also carry the 5 % RAS IS. */
export const RAS_IS_NATURES = new Set(['honoraires', 'commission', 'intellectuel', 'technique']);

export interface RasInput {
  customerType?: string | null;
  withholdsVat?: boolean | null;
  /** Validity of the client's attestation de régularité fiscale. */
  certificateValidUntil?: Date | null;
  /** Date of the settlement confirmation (defaults to now). */
  settlementDate?: Date;
  subtotalCents: number;
  taxCents: number;
  serviceNature?: string | null;
}

export interface RasResult {
  rasVatRate: number; // 0, 75 or 100
  rasVatCents: number;
  rasIsRate: number; // 0 or 5
  rasIsCents: number;
  netToPayCents: number; // TTC - RAS TVA - RAS IS
}

export function computeRas(input: RasInput): RasResult {
  const date = input.settlementDate ?? new Date();
  // Only B2B services: an individual never withholds.
  const isB2b = (input.customerType ?? 'company') !== 'individual';
  const applies = isB2b && input.withholdsVat === true && date.getTime() >= RAS_START_DATE.getTime();
  const certificateValid =
    input.certificateValidUntil != null && input.certificateValidUntil.getTime() >= date.getTime();

  const rasVatRate = applies ? (certificateValid ? 75 : 100) : 0;
  const rasVatCents = Math.round((input.taxCents * rasVatRate) / 100);

  const rasIsRate = applies && input.serviceNature && RAS_IS_NATURES.has(input.serviceNature) ? 5 : 0;
  const rasIsCents = Math.round((input.subtotalCents * rasIsRate) / 100);

  const netToPayCents = input.subtotalCents + input.taxCents - rasVatCents - rasIsCents;

  return { rasVatRate, rasVatCents, rasIsRate, rasIsCents, netToPayCents };
}
