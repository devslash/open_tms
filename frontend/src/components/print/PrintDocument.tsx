import React from 'react';
import { Printer } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useTheme } from '@/ThemeProvider';

export interface PrintMetaItem {
  label: string;
  value: React.ReactNode;
}

interface PrintButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string;
}

export function PrintButton({ label = 'Imprimer', className, ...props }: PrintButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={() => window.print()}
      {...props}
    >
      <Printer className="h-4 w-4" />
      {label}
    </Button>
  );
}

interface PrintHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  reference?: React.ReactNode;
  meta?: PrintMetaItem[];
}

/** En-tête de document visible uniquement à l'impression. */
export function PrintHeader({ title, subtitle, reference, meta = [] }: PrintHeaderProps) {
  const { systemName, logoUrl } = useTheme();

  return (
    <div className="mb-6 hidden border-b-2 border-foreground pb-4 print:block">
      <div className="flex items-start justify-between gap-6">
        <div className="flex items-center gap-3">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={systemName}
              className="h-12 w-auto max-w-[180px] object-contain"
            />
          )}
          <div>
            <div className="text-base font-bold">{systemName}</div>
            {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold uppercase tracking-tight">{title}</div>
          {reference && <div className="mt-1 font-mono text-sm font-semibold">{reference}</div>}
        </div>
      </div>
      {meta.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-x-6 gap-y-2 text-xs">
          {meta.map(item => (
            <div key={item.label}>
              <div className="uppercase tracking-wide text-muted-foreground">{item.label}</div>
              <div className="font-medium">{item.value}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface PrintFooterProps {
  note?: React.ReactNode;
}

/** Pied de page visible uniquement à l'impression. */
export function PrintFooter({ note }: PrintFooterProps) {
  const { systemName } = useTheme();
  const printedAt = new Date().toLocaleString('fr-FR');

  return (
    <div className="mt-8 hidden items-center justify-between border-t border-border pt-2 text-[10px] text-muted-foreground print:flex">
      <span>
        {systemName}
        {note ? ` · ${note}` : ''}
      </span>
      <span>Imprimé le {printedAt}</span>
    </div>
  );
}
