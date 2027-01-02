import React, { useState } from 'react';
import { toast } from 'sonner';
import {
  BarChart3,
  CreditCard,
  DollarSign,
  Download,
  Loader2,
  Receipt,
  Truck,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getErrorMessage } from '@/lib/apiFeedback';
import { downloadApiFile } from '@/lib/fileDownload';
import { cn } from '@/lib/utils';

interface ExportOption {
  key: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  endpoint: string;
  supportsDateRange: boolean;
  extraParams?: { key: string; label: string; options: { value: string; label: string }[] }[];
}

const EXPORTS: ExportOption[] = [
  {
    key: 'invoices',
    label: 'Registre des factures',
    description: 'Toutes les factures clients avec détail des lignes — totaux, statut de paiement, soldes',
    icon: Receipt,
    endpoint: '/api/v1/reports/export/invoices',
    supportsDateRange: true,
    extraParams: [{ key: 'status', label: 'Statut', options: [
      { value: 'all', label: 'Tous' }, { value: 'draft', label: 'Brouillon' }, { value: 'sent', label: 'Envoyée' },
      { value: 'paid', label: 'Payée' }, { value: 'overdue', label: 'En retard' }, { value: 'void', label: 'Annulée' },
    ]}],
  },
  {
    key: 'carrier-invoices',
    label: 'Registre des factures transporteur',
    description: 'Toutes les factures transporteur avec résultats d’audit fret — statut de rapprochement, écart, lignes',
    icon: Truck,
    endpoint: '/api/v1/reports/export/carrier-invoices',
    supportsDateRange: true,
    extraParams: [{ key: 'status', label: 'Statut', options: [
      { value: 'all', label: 'Tous' }, { value: 'received', label: 'Reçue' }, { value: 'approved', label: 'Approuvée' },
      { value: 'paid', label: 'Payée' }, { value: 'discrepancy', label: 'Écart' },
    ]}],
  },
  {
    key: 'payments',
    label: 'Journal des paiements',
    description: 'Tous les paiements clients reçus — date, facture, montant, méthode, référence',
    icon: CreditCard,
    endpoint: '/api/v1/reports/export/payments',
    supportsDateRange: true,
  },
  {
    key: 'charges',
    label: 'Détail des charges',
    description: 'Toutes les charges de revenus et de coûts sur les expéditions — pour analyse de marge et rapprochement',
    icon: DollarSign,
    endpoint: '/api/v1/reports/export/charges',
    supportsDateRange: true,
    extraParams: [{ key: 'chargeCategory', label: 'Catégorie', options: [
      { value: 'all', label: 'Toutes' }, { value: 'revenue', label: 'Revenu' }, { value: 'cost', label: 'Coût' },
    ]}],
  },
  {
    key: 'ar-aging',
    label: 'Balance âgée AR',
    description: 'Factures impayées regroupées par ancienneté d’échéance par client',
    icon: BarChart3,
    endpoint: '/api/v1/reports/ar-aging/csv',
    supportsDateRange: false,
  },
];

export default function VNextFinanceExports() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);

  const [dateFrom, setDateFrom] = useState(thirtyDaysAgo);
  const [dateTo, setDateTo] = useState(today);
  const [extraFilters, setExtraFilters] = useState<Record<string, string>>({});
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (exp: ExportOption) => {
    const params = new URLSearchParams();
    if (exp.supportsDateRange) {
      if (dateFrom) params.set('from', dateFrom);
      if (dateTo) params.set('to', dateTo);
    }
    if (exp.extraParams) {
      for (const p of exp.extraParams) {
        const val = extraFilters[`${exp.key}-${p.key}`];
        if (val && val !== 'all') params.set(p.key, val);
      }
    }
    const qs = params.toString();
    setDownloading(exp.key);
    try {
      await downloadApiFile(
        `${exp.endpoint}${qs ? '?' + qs : ''}`,
        `${exp.key}-${today}.csv`
      );
    } catch (e) {
      toast.error(getErrorMessage(e, 'Téléchargement impossible'));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Financial Exports</h1>
          <p className="mt-1 text-sm text-muted-foreground">Download CSV files for your accounting system</p>
        </div>
      </div>

      <Card>
        <CardContent className="p-5">
          <h3 className="mb-3 text-base font-semibold">Date Range</h3>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="from">From</Label>
              <DatePicker id="from" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-[170px]" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="to">To</Label>
              <DatePicker id="to" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-[170px]" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  const d = new Date(); d.setDate(d.getDate() - 30);
                  setDateFrom(d.toISOString().slice(0, 10)); setDateTo(today);
                }}
              >
                Last 30 days
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  const d = new Date(); d.setDate(d.getDate() - 90);
                  setDateFrom(d.toISOString().slice(0, 10)); setDateTo(today);
                }}
              >
                Last 90 days
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setDateFrom(`${new Date().getFullYear()}-01-01`); setDateTo(today);
                }}
              >
                Year to date
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {EXPORTS.map(exp => {
          const Icon = exp.icon;
          return (
            <Card key={exp.key} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-5">
                <div className="mb-3 flex items-center gap-3">
                  <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', 'bg-primary/10 text-primary')}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold">{exp.label}</h3>
                </div>
                <p className="mb-4 flex-1 text-sm text-muted-foreground">{exp.description}</p>

                {exp.extraParams && (
                  <div className="mb-3 space-y-2">
                    {exp.extraParams.map(p => (
                      <Select
                        key={p.key}
                        value={extraFilters[`${exp.key}-${p.key}`] || 'all'}
                        onValueChange={v => setExtraFilters(prev => ({ ...prev, [`${exp.key}-${p.key}`]: v }))}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {p.options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ))}
                  </div>
                )}

                <Button variant="outline" className="w-full" onClick={() => download(exp)} disabled={!!downloading}>
                  {downloading === exp.key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Download CSV
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
