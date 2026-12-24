export const BRAND = {
  name: 'Fleetexia',
  signature: 'Pilotez votre flotte, du voyage à la facture',
  logo: {
    light: '/branding/fleetexia-logo-light.svg',
    dark: '/branding/fleetexia-logo-dark.svg',
    favicon: '/favicon.svg',
  },
} as const;

export type BrandConfig = typeof BRAND;
