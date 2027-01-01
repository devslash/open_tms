import * as React from 'react';
import { BRAND } from '@open-tms/shared';
import { useTheme } from '@/ThemeProvider';
import { cn } from '@/lib/utils';

interface LogoProps {
  variant?: 'default' | 'mono-light' | 'mono-dark';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
  /** Override the wordmark text (e.g., "Carrier Portal", "Warehouse"). */
  wordmark?: React.ReactNode;
}

const SIZES = {
  sm: { mark: 'h-7 w-7', icon: 'h-5 w-5', text: 'text-base', lockup: 'h-7' },
  md: { mark: 'h-9 w-9', icon: 'h-5 w-5', text: 'text-xl', lockup: 'h-9' },
  lg: { mark: 'h-12 w-12', icon: 'h-7 w-7', text: 'text-3xl', lockup: 'h-12' },
};

/**
 * Canonical Fleetexia logo lockup.
 *
 * The default lockup uses the light/dark SVG assets from the shared brand
 * configuration. Mono variants and custom wordmarks keep the inline mark so
 * they can inherit the surrounding text colour.
 */
export function Logo({
  variant = 'default',
  size = 'md',
  showWordmark = true,
  wordmark,
  className,
}: LogoProps) {
  const dims = SIZES[size];
  const { hasLogo, logoUrl, systemName } = useTheme();

  if (variant === 'default' && showWordmark && !wordmark) {
    if (hasLogo && logoUrl) {
      return (
        <span className={cn('inline-flex min-w-0 items-center', className)}>
          <img
            src={logoUrl}
            alt={systemName}
            className={cn('w-auto max-w-[190px] object-contain', dims.lockup)}
          />
        </span>
      );
    }

    if (systemName && systemName !== BRAND.name) {
      return (
        <span className={cn('inline-flex min-w-0 items-center gap-2.5 font-bold tracking-tight', className)}>
          <span className={cn('flex shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground', dims.mark)}>
            {systemName.slice(0, 2).toUpperCase()}
          </span>
          <span className={cn('max-w-[190px] truncate', dims.text)}>{systemName}</span>
        </span>
      );
    }

    return (
      <span className={cn('inline-flex items-center', className)}>
        <img
          src={BRAND.logo.light}
          alt={BRAND.name}
          className={cn('brand-logo-light w-auto', dims.lockup)}
        />
        <img
          src={BRAND.logo.dark}
          alt={BRAND.name}
          className={cn('brand-logo-dark w-auto', dims.lockup)}
        />
      </span>
    );
  }

  const markClasses = cn(
    'inline-flex items-center justify-center rounded-[10px]',
    dims.mark,
    variant === 'default' && 'bg-primary text-primary-foreground',
    variant === 'mono-light' && 'border border-foreground bg-transparent text-foreground',
    variant === 'mono-dark' && 'border border-white bg-transparent text-white',
  );

  const wordmarkColor =
    variant === 'default'
      ? 'text-foreground'
      : variant === 'mono-dark'
        ? 'text-white'
        : 'text-foreground';

  const accentColor =
    variant === 'default'
      ? 'text-primary'
      : variant === 'mono-dark'
        ? 'text-white'
        : 'text-foreground';

  const defaultWordmark = (
    <>
      {BRAND.name.slice(0, -4)}
      <span className={accentColor}>{BRAND.name.slice(-4)}</span>
    </>
  );

  return (
    <span className={cn('inline-flex items-center gap-3 font-bold tracking-tight', className)}>
      <span className={markClasses} aria-hidden>
        <svg
          className={dims.icon}
          fill="none"
          viewBox="0 0 32 32"
          stroke="currentColor"
          strokeWidth={2.6}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 25V7h12M8 16h7M21 19l4 5-4 5"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className={cn(dims.text, wordmarkColor, 'leading-none')}>
          {wordmark ?? defaultWordmark}
        </span>
      )}
    </span>
  );
}
