import { getCountryCode, getCountryFlagEmoji } from '../components/CountryFlag';
import { getVehicleIllustration } from '../vnext-design/vehicleIllustrations';

describe('fleet illustrations', () => {
  it('selects the compact European truck image for short/rigid vehicle types', () => {
    expect(getVehicleIllustration('Camion court', undefined, true).src)
      .toBe('/images/european-truck-short-placeholder.svg');
    expect(getVehicleIllustration('rigid truck', undefined, true).src)
      .toBe('/images/european-truck-short-placeholder.svg');
  });

  it('uses the long European truck image for long-haul or unrecognized vehicle types', () => {
    expect(getVehicleIllustration('long haul', undefined, true).src)
      .toBe('/images/european-truck-placeholder.svg');
    expect(getVehicleIllustration('type personnalisé', undefined, true).src)
      .toBe('/images/european-truck-placeholder.svg');
  });

  it.each([
    ['semi', '/images/european-truck-trailer-placeholder.svg'],
    ['citerne', '/images/european-trailer-tanker-placeholder.svg'],
    ['plateau', '/images/european-trailer-flatbed-placeholder.svg'],
    ['porte-conteneur', '/images/european-trailer-container-placeholder.svg'],
    ['frigo', '/images/european-trailer-reefer-placeholder.svg'],
  ])('selects the %s illustration when only a trailer is assigned', (type, expectedSrc) => {
    expect(getVehicleIllustration(undefined, type, false).src).toBe(expectedSrc);
  });

  it('prefers the assigned truck image when both truck and trailer are present', () => {
    expect(getVehicleIllustration('short', 'citerne', true).src)
      .toBe('/images/european-truck-short-placeholder.svg');
  });
});

describe('country flags', () => {
  it.each([
    ['MA', 'MA'],
    ['Maroc', 'MA'],
    ['France', 'FR'],
    ['España', 'ES'],
    ['Côte d’Ivoire', 'CI'],
  ])('normalizes %s to ISO country code %s', (country, expectedCode) => {
    expect(getCountryCode(country)).toBe(expectedCode);
  });

  it('returns no flag for missing or unrecognized country values', () => {
    expect(getCountryCode(null)).toBeNull();
    expect(getCountryCode('unknown place')).toBeNull();
  });

  it('creates a Unicode flag for other valid ISO-2 codes', () => {
    expect(getCountryFlagEmoji('DZ')).toBe('🇩🇿');
    expect(getCountryFlagEmoji('not-a-code')).toBeNull();
  });
});
