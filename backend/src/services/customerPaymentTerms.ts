/**
 * Legal payment-term rules for customer invoices (law 2026): an invoice must be
 * paid at most 60 days after its issue date. Every invoice creation path goes
 * through this helper so a customer set to "Net 90" (or any bad data) can never
 * produce a due date beyond 60 days.
 */

export const MAX_INVOICE_PAYMENT_TERMS_DAYS = 60;
export const DEFAULT_INVOICE_PAYMENT_TERMS_DAYS = 30;

/** Clamps a customer's payment terms to the legal range [0, 60]. */
export function clampPaymentTermsDays(paymentTermsDays: number | null | undefined): number {
  if (typeof paymentTermsDays !== 'number' || !Number.isFinite(paymentTermsDays)) {
    return DEFAULT_INVOICE_PAYMENT_TERMS_DAYS;
  }
  return Math.min(MAX_INVOICE_PAYMENT_TERMS_DAYS, Math.max(0, Math.floor(paymentTermsDays)));
}

/** Computes the invoice due date from its issue date, capped at 60 days by law. */
export function computeInvoiceDueDate(
  issueDate: Date | string,
  paymentTermsDays: number | null | undefined,
): Date {
  const base = issueDate instanceof Date ? new Date(issueDate) : new Date(issueDate);
  const dueDate = new Date(base);
  dueDate.setDate(dueDate.getDate() + clampPaymentTermsDays(paymentTermsDays));
  return dueDate;
}
