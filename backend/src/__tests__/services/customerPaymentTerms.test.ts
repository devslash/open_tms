import {
  clampPaymentTermsDays,
  computeInvoiceDueDate,
  DEFAULT_INVOICE_PAYMENT_TERMS_DAYS,
  MAX_INVOICE_PAYMENT_TERMS_DAYS,
} from '../../services/customerPaymentTerms.js';

describe('customerPaymentTerms (law 2026: 60-day cap)', () => {
  it('caps customer payment terms at 60 days', () => {
    expect(MAX_INVOICE_PAYMENT_TERMS_DAYS).toBe(60);
    expect(clampPaymentTermsDays(90)).toBe(60);
    expect(clampPaymentTermsDays(60)).toBe(60);
    expect(clampPaymentTermsDays(45)).toBe(45);
  });

  it('floors and bounds invalid values', () => {
    expect(clampPaymentTermsDays(12.9)).toBe(12);
    expect(clampPaymentTermsDays(-5)).toBe(0);
    expect(clampPaymentTermsDays(Number.NaN)).toBe(DEFAULT_INVOICE_PAYMENT_TERMS_DAYS);
    expect(clampPaymentTermsDays(undefined)).toBe(DEFAULT_INVOICE_PAYMENT_TERMS_DAYS);
    expect(clampPaymentTermsDays(null)).toBe(DEFAULT_INVOICE_PAYMENT_TERMS_DAYS);
  });

  it('computes the due date from the issue date, never beyond 60 days', () => {
    const issue = new Date('2026-01-01T10:00:00.000Z');
    expect(computeInvoiceDueDate(issue, 30).toISOString()).toBe('2026-01-31T10:00:00.000Z');
    expect(computeInvoiceDueDate(issue, 90).toISOString()).toBe('2026-03-02T10:00:00.000Z');
    expect(computeInvoiceDueDate('2026-01-01T10:00:00.000Z', 0).toISOString()).toBe('2026-01-01T10:00:00.000Z');
  });
});
