export const BRAND = {
  name: 'Fleetexia',
  signature: 'Pilotez votre flotte, du voyage à la facture',
  logo: {
    // Nommage des fichiers par fond d'écran :
    // - fleetexia-logo-light.svg : version sombre pour fond clair (thème light)
    // - fleetexia-logo-dark.svg  : version claire pour fond sombre (thème dark)
    light: '/branding/fleetexia-logo-light.svg',
    dark: '/branding/fleetexia-logo-dark.svg',
    favicon: '/favicon.svg',
  },
} as const;

export type BrandConfig = typeof BRAND;
