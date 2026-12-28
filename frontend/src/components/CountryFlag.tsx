import { cn } from '@/lib/utils';

const COUNTRY_ALIASES: Record<string, string> = {
  maroc: 'MA',
  morocco: 'MA',
  mar: 'MA',
  'royaume du maroc': 'MA',
  france: 'FR',
  fra: 'FR',
  espagne: 'ES',
  spain: 'ES',
  esp: 'ES',
  espana: 'ES',
  portugal: 'PT',
  prt: 'PT',
  belgique: 'BE',
  belgium: 'BE',
  bel: 'BE',
  'pays bas': 'NL',
  'netherlands': 'NL',
  nld: 'NL',
  hollande: 'NL',
  allemagne: 'DE',
  germany: 'DE',
  deu: 'DE',
  italie: 'IT',
  italy: 'IT',
  ita: 'IT',
  'royaume uni': 'GB',
  'united kingdom': 'GB',
  gbr: 'GB',
  uk: 'GB',
  angleterre: 'GB',
  irlande: 'IE',
  ireland: 'IE',
  suisse: 'CH',
  switzerland: 'CH',
  luxembourg: 'LU',
  autriche: 'AT',
  austria: 'AT',
  pologne: 'PL',
  poland: 'PL',
  'republique tcheque': 'CZ',
  'czech republic': 'CZ',
  algerie: 'DZ',
  algeria: 'DZ',
  tunisie: 'TN',
  tunisia: 'TN',
  mauritanie: 'MR',
  mauritania: 'MR',
  senegal: 'SN',
  'cote d ivoire': 'CI',
  'ivory coast': 'CI',
  turquie: 'TR',
  turkey: 'TR',
  danemark: 'DK',
  denmark: 'DK',
  suede: 'SE',
  sweden: 'SE',
  norvege: 'NO',
  norway: 'NO',
  finlande: 'FI',
  finland: 'FI',
  grece: 'GR',
  greece: 'GR',
  roumanie: 'RO',
  romania: 'RO',
  bulgarie: 'BG',
  bulgaria: 'BG',
  hongrie: 'HU',
  hungary: 'HU',
  croatie: 'HR',
  croatia: 'HR',
  slovenie: 'SI',
  slovenia: 'SI',
  slovaquie: 'SK',
  slovakia: 'SK',
  serbie: 'RS',
  serbia: 'RS',
  ukraine: 'UA',
  estonie: 'EE',
  estonia: 'EE',
  lettonie: 'LV',
  latvia: 'LV',
  lituanie: 'LT',
  lithuania: 'LT',
};

const LOCAL_FLAG_CODES = new Set(['MA', 'FR', 'ES', 'PT', 'BE', 'NL', 'DE', 'IT', 'GB']);

function normalizeCountryName(country: string): string {
  return country
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function getCountryCode(country?: string | null): string | null {
  if (!country?.trim()) return null;
  const normalized = normalizeCountryName(country);
  if (/^[a-z]{2}$/i.test(normalized)) return normalized.toUpperCase();
  return COUNTRY_ALIASES[normalized] || null;
}

export function getCountryFlagEmoji(code: string): string | null {
  const normalized = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return null;
  return String.fromCodePoint(
    ...Array.from(normalized, (letter) => 0x1f1e6 + letter.charCodeAt(0) - 65),
  );
}

interface CountryFlagProps {
  country?: string | null;
  className?: string;
}

/** Shows a local flag SVG for common Fleetexia routes, and a Unicode flag for other ISO-2 codes. */
export function CountryFlag({ country, className }: CountryFlagProps) {
  const code = getCountryCode(country);
  if (!code) return null;

  const label = country?.trim() || code;
  const sharedClassName = cn('inline-flex shrink-0 items-center justify-center', className);

  if (LOCAL_FLAG_CODES.has(code)) {
    return (
      <img
        src={`/images/flags/${code.toLowerCase()}.svg`}
        alt={`Drapeau ${label}`}
        title={label}
        width={36}
        height={24}
        loading="lazy"
        decoding="async"
        className={cn(sharedClassName, 'h-4 w-6 rounded-sm border border-border object-cover')}
      />
    );
  }

  const emoji = getCountryFlagEmoji(code);
  return emoji ? (
    <span role="img" aria-label={`Drapeau ${label}`} title={label} className={sharedClassName}>
      {emoji}
    </span>
  ) : null;
}
