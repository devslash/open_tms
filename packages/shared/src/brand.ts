export const BRAND = {
  name: 'Fleetexia',
  signature: 'Pilotez votre flotte, du voyage à la facture',
  logo: {
    light: '/branding/fleetexia-logo-dark.svg',
    dark: '/branding/fleetexia-logo-light.svg',
    favicon: '/favicon.svg',
  },
} as const;

export type BrandConfig = typeof BRAND;
