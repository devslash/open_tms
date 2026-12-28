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
  /** Informations de l'émetteur (organisation) pour l'en-tête de facture */
  orgInfo?: {
    name?: string;
    address1?: string;
    address2?: string;
    city?: string;
    postalCode?: string;
    country?: string;
    phone?: string;
    email?: string;
    rcNumber?: string;
    ifNumber?: string;
    cnssNumber?: string;
    iceNumber?: string;
    patenteNumber?: string;
    capital?: string;
  };
  /** Informations du client (facturé) pour l'en-tête de facture */
  customerInfo?: {
    name?: string;
    address1?: string;
    address2?: string;
    city?: string;
    postalCode?: string;
    country?: string;
    ifNumber?: string;
  };
}

interface PrintFooterProps {
  note?: React.ReactNode;
  /** Informations de l'émetteur pour le pied de page */
  orgInfo?: {
    name?: string;
    address1?: string;
    city?: string;
    postalCode?: string;
    country?: string;
    phone?: string;
    email?: string;
    rcNumber?: string;
    ifNumber?: string;
    cnssNumber?: string;
    iceNumber?: string;
    capital?: string;
  };
}

/** En-tête de document visible uniquement à l'impression. */
export function PrintHeader({ title, subtitle, reference, meta = [], orgInfo, customerInfo }: PrintHeaderProps) {
  const { systemName, logoUrl } = useTheme();

  return (
    <div className="mb-6 hidden border-b-2 border-foreground pb-4 print:block">
      <div className="flex flex-wrap items-start justify-between gap-4 md:flex-nowrap md:items-center">
        {/* Émetteur (logo + nom entreprise) */}
        <div className="flex items-start gap-3 md:flex-col md:items-start">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={systemName}
              className="h-12 w-auto max-w-[180px] object-contain"
            />
          )}
          <div>
            <div className="text-base font-bold">{orgInfo?.name || systemName}</div>
            {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
            {orgInfo?.address1 && (
              <div className="text-xs text-muted-foreground">
                {orgInfo.address1}{orgInfo.address2 ? `, ${orgInfo.address2}` : ''}
              </div>
            )}
            {orgInfo?.city || orgInfo?.postalCode || orgInfo?.country && (
              <div className="text-xs text-muted-foreground">
                {orgInfo.postalCode || ''} {orgInfo.city || ''} {orgInfo.country || ''}
              </div>
            )}
            {orgInfo?.phone && (
              <div className="text-xs text-muted-foreground">
                <span className="text-[10px]">Tél :</span> {orgInfo.phone}
              </div>
            )}
            {orgInfo?.email && (
              <div className="text-xs text-muted-foreground">
                <span className="text-[10px]">Email :</span> {orgInfo.email}
              </div>
            )}
          </div>
        </div>

        {/* Référence et métadonnées de facture */}
        <div className="flex flex-col items-end gap-2 md:items-start md:text-right w-full md:w-auto">
          <div className="text-2xl font-bold uppercase tracking-tight">{title}</div>
          {reference && <div className="mt-1 font-mono text-sm font-semibold">{reference}</div>}
          {meta.length > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mt-1">
              {meta.map(item => (
                <div key={item.label}>
                  <div className="uppercase tracking-wide text-[10px] text-muted-foreground">{item.label}</div>
                  <div className="font-medium text-sm">{item.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Client (facturé) */}
        {customerInfo && (
          <div className="flex items-start gap-3 md:flex-col md:items-start text-sm">
            <div className="text-xs font-semibold text-muted-foreground uppercase">Client :</div>
            <div className="font-medium">{customerInfo.name}</div>
            {customerInfo.address1 && (
              <div className="text-xs text-muted-foreground">
                {customerInfo.address1}{customerInfo.address2 ? `, ${customerInfo.address2}` : ''}
              </div>
            )}
            {customerInfo.city || customerInfo.postalCode || customerInfo.country && (
              <div className="text-xs text-muted-foreground">
                {customerInfo.postalCode || ''} {customerInfo.city || ''} {customerInfo.country || ''}
              </div>
            )}
            {customerInfo?.ifNumber && (
              <div className="text-xs text-muted-foreground">
                <span className="text-[10px]">IF :</span> {customerInfo.ifNumber}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Pied de page visible uniquement à l'impression. */
export function PrintFooter({ note, orgInfo }: PrintFooterProps) {
  const { systemName } = useTheme();
  const printedAt = new Date().toLocaleString('fr-FR');

  return (
    <div className="mt-8 hidden items-center justify-between border-t border-border pt-2 text-[10px] text-muted-foreground print:flex">
      <div className="flex flex-col items-start gap-1 text-sm">
        <div className="font-bold">{systemName}</div>
        {orgInfo?.address1 && (
          <div className="text-xs">
            {orgInfo.address1}{orgInfo.postalCode || orgInfo.city ? `, ${orgInfo.postalCode || ''} ${orgInfo.city || ''}` : ''}
          </div>
        )}
        {orgInfo?.phone && (
          <div className="text-xs">Tél : {orgInfo.phone}</div>
        )}
        {orgInfo?.email && (
          <div className="text-xs">Email : {orgInfo.email}</div>
        )}
        {orgInfo?.rcNumber && (
          <div className="text-xs">RC : {orgInfo.rcNumber}</div>
        )}
        {orgInfo?.ifNumber && (
          <div className="text-xs">IF : {orgInfo.ifNumber}</div>
        )}
        {orgInfo?.cnssNumber && (
          <div className="text-xs">CNSS : {orgInfo.cnssNumber}</div>
        )}
        {orgInfo?.iceNumber && (
          <div className="text-xs">ICE : {orgInfo.iceNumber}</div>
        )}
        {orgInfo?.capital && (
          <div className="text-xs">Capital : {orgInfo.capital}</div>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span>IMPRIMÉ LE {printedAt}</span>
        {note && <span className="px-1">·</span>}
        {note && <span>{note}</span>}
      </div>
    </div>
  );
}
