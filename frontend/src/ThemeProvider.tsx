import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { BRAND } from '@open-tms/shared';
import { API_URL } from './api';

interface ThemeContextValue {
  hasLogo: boolean;
  logoUrl: string | null;
  themeUpdatedAt: string | null;
  systemName: string;
  reloadTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  hasLogo: false,
  logoUrl: null,
  themeUpdatedAt: null,
  systemName: BRAND.name,
  reloadTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

const THEME_CACHE_KEY = 'open-tms-theme-cache';

/**
 * Les options de thème historiques utilisent des noms Material (primary,
 * surface, outline...). Tailwind/shadcn consomme des canaux HSL dans des
 * variables `--shadcn-*`. Cette table fait le pont entre les deux.
 */
const THEME_TOKEN_MAP: Record<string, string[]> = {
  primary: ['--shadcn-primary', '--shadcn-ring'],
  'on-primary': ['--shadcn-primary-foreground'],
  secondary: ['--shadcn-secondary'],
  'on-secondary': ['--shadcn-secondary-foreground'],
  error: ['--shadcn-destructive'],
  'on-error': ['--shadcn-destructive-foreground'],
  success: ['--shadcn-success'],
  'on-success': ['--shadcn-success-foreground'],
  warning: ['--shadcn-warning'],
  'on-warning': ['--shadcn-warning-foreground'],
  info: ['--shadcn-info'],
  'on-info': ['--shadcn-info-foreground'],
  outline: ['--shadcn-border'],
  'outline-variant': ['--shadcn-input'],
  background: ['--shadcn-background'],
  'on-background': ['--shadcn-foreground'],
  surface: ['--shadcn-card', '--shadcn-popover'],
  'on-surface': ['--shadcn-card-foreground', '--shadcn-popover-foreground'],
  'surface-container-lowest': ['--shadcn-popover'],
  'surface-container-low': ['--shadcn-card'],
  'surface-container': ['--shadcn-muted'],
  'surface-container-high': ['--shadcn-secondary'],
  'surface-container-highest': ['--shadcn-accent'],
  'surface-variant': ['--shadcn-muted'],
  'on-surface-variant': ['--shadcn-muted-foreground'],
};

function colorToHslChannels(value: string): string | null {
  const trimmed = value.trim();
  const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let chars = hex[1];
    if (chars.length === 3) chars = chars.split('').map(c => c + c).join('');
    const r = parseInt(chars.slice(0, 2), 16) / 255;
    const g = parseInt(chars.slice(2, 4), 16) / 255;
    const b = parseInt(chars.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0;
    if (delta !== 0) {
      if (max === r) h = ((g - b) / delta) % 6;
      else if (max === g) h = (b - r) / delta + 2;
      else h = (r - g) / delta + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  }

  const rgb = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i);
  if (rgb) {
    const r = Number(rgb[1]) / 255;
    const g = Number(rgb[2]) / 255;
    const b = Number(rgb[3]) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0;
    if (delta !== 0) {
      if (max === r) h = ((g - b) / delta) % 6;
      else if (max === g) h = (b - r) / delta + 2;
      else h = (r - g) / delta + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  }

  // Déjà au format "221 83% 53%" attendu par Tailwind.
  if (/^\d{1,3}\s+\d{1,3}%\s+\d{1,3}%$/.test(trimmed)) return trimmed;
  return null;
}

interface CachedTheme {
  themeConfig: Record<string, string> | null;
  themeUpdatedAt: string | null;
  hasLogo: boolean;
  systemName?: string;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [hasLogo, setHasLogo] = useState(false);
  const [themeUpdatedAt, setThemeUpdatedAt] = useState<string | null>(null);
  const [systemName, setSystemName] = useState<string>(BRAND.name);

  const applyTheme = useCallback((config: Record<string, string> | null) => {
    const root = document.documentElement;
    // Remove any previously applied theme overrides.
    root.style.cssText = '';
    if (!config) return;

    for (const [key, rawValue] of Object.entries(config)) {
      const variables = THEME_TOKEN_MAP[key];
      if (!variables) continue;
      const value = colorToHslChannels(rawValue);
      if (!value) continue;
      for (const variable of variables) {
        root.style.setProperty(variable, value);
      }
    }

    // When a custom primary colour is configured without an explicit
    // on-primary colour, pick a readable foreground automatically so that
    // primary buttons stay legible across light and dark modes.
    if (config.primary && !config['on-primary']) {
      const channels = colorToHslChannels(config.primary);
      const lightness = channels ? Number(channels.split(' ')[2]?.replace('%', '')) : NaN;
      if (!Number.isNaN(lightness)) {
        root.style.setProperty(
          '--shadcn-primary-foreground',
          lightness > 62 ? '222 47% 11%' : '0 0% 100%',
        );
      }
    }
  }, []);

  const loadTheme = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/theme`);
      const result = await res.json();
      if (result.data) {
        const { themeConfig, themeUpdatedAt: updatedAt, hasLogo: logo, systemName: name } = result.data;

        // Check cache — skip reapply if unchanged
        const cached = sessionStorage.getItem(THEME_CACHE_KEY);
        if (cached) {
          const parsed: CachedTheme = JSON.parse(cached);
          if (parsed.themeUpdatedAt === updatedAt) {
            // Cache valid, but still apply in case DOM was reset
            applyTheme(parsed.themeConfig);
            setHasLogo(parsed.hasLogo);
            setThemeUpdatedAt(parsed.themeUpdatedAt);
            setSystemName(parsed.systemName || BRAND.name);
            return;
          }
        }

        applyTheme(themeConfig);
        setHasLogo(logo);
        setThemeUpdatedAt(updatedAt);
        setSystemName(name || BRAND.name);

        // Cache for session
        sessionStorage.setItem(THEME_CACHE_KEY, JSON.stringify({
          themeConfig,
          themeUpdatedAt: updatedAt,
          hasLogo: logo,
          systemName: name || BRAND.name,
        }));
      }
    } catch {
      // Theme load failure is non-critical — defaults apply via CSS
    }
  }, [applyTheme]);

  useEffect(() => {
    loadTheme();
  }, [loadTheme]);

  useEffect(() => {
    // Keep the browser tab title on the organisation name instead of the
    // default brand shipped in index.html. Page-specific titles (invoice
    // print) are left untouched once they have been set.
    if (document.title === BRAND.name) {
      document.title = systemName;
    }
  }, [systemName]);

  const reloadTheme = useCallback(() => {
    sessionStorage.removeItem(THEME_CACHE_KEY);
    loadTheme();
  }, [loadTheme]);

  const logoUrl = hasLogo
    ? `${API_URL}/api/v1/theme/logo${themeUpdatedAt ? `?v=${encodeURIComponent(themeUpdatedAt)}` : ''}`
    : null;

  return (
    <ThemeContext.Provider value={{ hasLogo, logoUrl, themeUpdatedAt, systemName, reloadTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
