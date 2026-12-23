import { computeRas, RAS_START_DATE } from '@open-tms/shared';

const afterStart = new Date('2026-09-01T00:00:00.000Z');

describe('computeRas', () => {
  it('withholds 75 % of the VAT when the tax certificate is valid', () => {
    const ras = computeRas({
      customerType: 'company',
      withholdsVat: true,
      certificateValidUntil: new Date('2027-01-01T00:00:00.000Z'),
      settlementDate: afterStart,
      subtotalCents: 10000000,
      taxCents: 2000000,
      serviceNature: 'transport',
    });
    expect(ras.rasVatRate).toBe(75);
    expect(ras.rasVatCents).toBe(1500000);
    expect(ras.netToPayCents).toBe(10500000);
  });

  it('withholds 100 % of the VAT without a valid certificate', () => {
    const ras = computeRas({
      customerType: 'factory',
      withholdsVat: true,
      certificateValidUntil: null,
      settlementDate: afterStart,
      subtotalCents: 10000000,
      taxCents: 2000000,
    });
    expect(ras.rasVatRate).toBe(100);
    expect(ras.rasVatCents).toBe(2000000);
    expect(ras.netToPayCents).toBe(10000000);
  });

  it('adds 5 % RAS IS on the pre-tax amount for fees and technical services', () => {
    const ras = computeRas({
      customerType: 'company',
      withholdsVat: true,
      certificateValidUntil: new Date('2027-01-01T00:00:00.000Z'),
      settlementDate: afterStart,
      subtotalCents: 10000000,
      taxCents: 2000000,
      serviceNature: 'honoraires',
    });
    expect(ras.rasIsRate).toBe(5);
    expect(ras.rasIsCents).toBe(500000);
    expect(ras.netToPayCents).toBe(10000000);
  });

  it('does not apply RAS IS to transport', () => {
    const ras = computeRas({
      customerType: 'company', withholdsVat: true, settlementDate: afterStart,
      subtotalCents: 10000000, taxCents: 2000000, serviceNature: 'transport',
    });
    expect(ras.rasIsRate).toBe(0);
    expect(ras.rasIsCents).toBe(0);
  });

  it('never withholds from an individual', () => {
    const ras = computeRas({
      customerType: 'individual', withholdsVat: true, settlementDate: afterStart,
      subtotalCents: 10000000, taxCents: 2000000,
    });
    expect(ras.rasVatRate).toBe(0);
    expect(ras.rasVatCents).toBe(0);
    expect(ras.netToPayCents).toBe(12000000);
  });

  it('does not withhold before 1 July 2026', () => {
    const ras = computeRas({
      customerType: 'company', withholdsVat: true,
      settlementDate: new Date(RAS_START_DATE.getTime() - 86400000),
      subtotalCents: 10000000, taxCents: 2000000,
    });
    expect(ras.rasVatRate).toBe(0);
    expect(ras.rasVatCents).toBe(0);
  });

  it('ignores a certificate that has expired by the settlement date', () => {
    const ras = computeRas({
      customerType: 'company', withholdsVat: true,
      certificateValidUntil: new Date('2026-08-01T00:00:00.000Z'),
      settlementDate: afterStart,
      subtotalCents: 10000000, taxCents: 2000000,
    });
    expect(ras.rasVatRate).toBe(100);
  });
});
