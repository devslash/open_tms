import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Package,
  Truck,
  XCircle,
} from 'lucide-react';

import { API_URL } from '../api';
import { PrintButton, PrintFooter, PrintHeader } from '@/components/print/PrintDocument';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { readApiError } from '@/lib/apiFeedback';
import { downloadApiFile } from '@/lib/fileDownload';
import { cn } from '@/lib/utils';

interface DailySummary {
  date: string;
  generatedAt: string;
  shipmentsByStatus: Record<string, number>;
  ordersByDeliveryStatus: Record<string, number>;
  totalShipments: number;
  totalOrders: number;
  exceptionCount: number;
}

const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  ready: 'Prêt au départ',
  in_progress: 'En route',
  complete: 'Terminé',
};

const DELIVERY_STATUS_LABELS: Record<string, string> = {
  not_moving: 'Sans mouvement',
  in_transit: 'En transit',
  delivered: 'Livré',
  exception: 'Exception',
  cancelled: 'Annulé',
};

const STAT_TONES = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/15 text-success',
  info: 'bg-info/15 text-info',
  warning: 'bg-warning/15 text-warning',
} as const;

function formatCount(value: number): string {
  return value.toLocaleString('fr-FR');
}

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function StatusBreakdown({
  title,
  counts,
  labels,
  total,
}: {
  title: string;
  counts: Record<string, number>;
  labels: Record<string, string>;
  total: number;
}) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, count]) => count));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {rows.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Aucune donnée pour cette date.
          </p>
        )}
        {rows.map(([status, count]) => (
          <div key={status}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">{labels[status] || status.replace(/_/g, ' ')}</span>
              <span className="text-muted-foreground">
                {formatCount(count)} · {total > 0 ? Math.round((count / total) * 100) : 0} %
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(count / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function VNextDailyReport() {
  const now = new Date();
  const todayISO = now.toISOString().split('T')[0];
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function fetchSummary() {
      try {
        const res = await fetch(`${API_URL}/api/v1/reports/daily/summary?date=${todayISO}`);
        if (!res.ok) {
          throw new Error(await readApiError(res, 'Chargement du rapport impossible'));
        }
        const json = await res.json();
        if (!cancelled) {
          setSummary(json.data);
          setError('');
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Chargement du rapport impossible');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchSummary();
    return () => { cancelled = true; };
  }, [todayISO]);

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadApiFile(
        `/api/v1/reports/daily?date=${todayISO}&format=xlsx`,
        `Rapport-journalier-${todayISO}.xlsx`
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Téléchargement impossible');
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
        <h3 className="text-lg font-medium">Chargement…</h3>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <XCircle className="h-5 w-5" />
        {error || 'Rapport indisponible.'}
      </div>
    );
  }

  const deliveredOrders = summary.ordersByDeliveryStatus.delivered || 0;
  const pendingShipments = (summary.shipmentsByStatus.ready || 0) + (summary.shipmentsByStatus.in_progress || 0);
  const stats = [
    { tone: 'primary' as const, label: 'Voyages du jour', value: summary.totalShipments, icon: Truck },
    { tone: 'info' as const, label: 'Commandes du jour', value: summary.totalOrders, icon: Package },
    { tone: 'success' as const, label: 'Commandes livrées', value: deliveredOrders, icon: CheckCircle2 },
    { tone: 'warning' as const, label: 'Exceptions', value: summary.exceptionCount, icon: AlertTriangle },
  ];

  return (
    <div className="space-y-6 print:space-y-4">
      <PrintHeader
        title="Rapport journalier"
        subtitle="Synthèse des opérations"
        reference={summary.date}
        meta={[
          { label: 'Date du rapport', value: formatDate(summary.date) },
          { label: 'Généré le', value: new Date(summary.generatedAt).toLocaleString('fr-FR') },
          { label: 'Voyages', value: formatCount(summary.totalShipments) },
          { label: 'Commandes', value: formatCount(summary.totalOrders) },
          { label: 'Exceptions', value: formatCount(summary.exceptionCount) },
        ]}
      />

      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Rapport journalier</h1>
          <p className="mt-1 text-sm text-muted-foreground">{formatDate(summary.date)}</p>
        </div>
        <div className="flex gap-2">
          <PrintButton label="Imprimer" />
          <Button variant="outline" size="sm" onClick={handleDownload} disabled={downloading}>
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Excel
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(stat => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5">
              <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', STAT_TONES[stat.tone])}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight">{formatCount(stat.value)}</div>
              <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <StatusBreakdown
          title="Voyages par statut"
          counts={summary.shipmentsByStatus}
          labels={SHIPMENT_STATUS_LABELS}
          total={summary.totalShipments}
        />
        <StatusBreakdown
          title="Commandes par statut de livraison"
          counts={summary.ordersByDeliveryStatus}
          labels={DELIVERY_STATUS_LABELS}
          total={summary.totalOrders}
        />
      </div>

      <Card className="print:border-0 print:shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Synthèse de la journée</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <div className="text-2xl font-bold tracking-tight">{formatCount(pendingShipments)}</div>
              <div className="mt-1 text-sm text-muted-foreground">Voyages prêts ou en route</div>
            </div>
            <div>
              <div className="text-2xl font-bold tracking-tight">{formatCount(deliveredOrders)}</div>
              <div className="mt-1 text-sm text-muted-foreground">Commandes livrées</div>
            </div>
            <div>
              <div className="text-2xl font-bold tracking-tight">{formatCount(summary.exceptionCount)}</div>
              <div className="mt-1 text-sm text-muted-foreground">Exceptions signalées</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <PrintFooter note={`Rapport journalier ${summary.date}`} />
    </div>
  );
}
