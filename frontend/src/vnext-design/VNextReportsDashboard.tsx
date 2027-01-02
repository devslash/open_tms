import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bug,
  CheckCircle2,
  Clock,
  CreditCard,
  FileWarning,
  Loader2,
  Plane,
  Receipt,
  ScrollText,
  ShieldCheck,
  Truck,
  TrendingDown,
  TrendingUp,
  Warehouse,
} from 'lucide-react';

import { API_URL } from '../api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

interface DashboardData {
  periodLabel: string;
  dateFrom: string;
  dateTo: string;
  shipments: {
    total: number;
    byStatus: Record<string, number>;
    inTransit: number;
    atLocations: number;
    complete: number;
  };
  orders: {
    total: number;
    byStatus: Record<string, number>;
    byDeliveryStatus: Record<string, number>;
  };
  issues: { open: number; inProgress: number; critical: number };
  financial: {
    periodLabel: string;
    totalRevenueCents: number;
    totalCostCents: number;
    totalMarginCents: number;
    marginPercent: number;
    shipmentCount: number;
    notInvoiced: number;
    invoiced: number;
    paid: number;
  };
  invoices: {
    outstanding: number;
    overdueCount: number;
    totalBalanceCents: number;
    overdueBalanceCents: number;
  };
  trends: {
    shipmentCountChange: number | null;
    revenueChange: number | null;
    marginChange: number | null;
    orderCountChange: number | null;
  };
}

type Period = '7d' | '30d' | 'mtd' | 'qtd' | 'ytd';

function formatCents(cents: number): string {
  if (Math.abs(cents) >= 100000000) {
    return `${(cents / 100000000).toFixed(1)} M`;
  }
  if (Math.abs(cents) >= 100000) {
    return `${(cents / 100000).toFixed(1)} K`;
  }
  return (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function trendInfo(change: number | null): { Icon: typeof TrendingUp; cls: string; text: string } | null {
  if (change == null) return null;
  if (change > 0) return { Icon: TrendingUp, cls: 'text-success', text: `+${change}%` };
  if (change < 0) return { Icon: TrendingDown, cls: 'text-destructive', text: `${change}%` };
  return { Icon: TrendingUp, cls: 'text-muted-foreground', text: '0%' };
}

function periodDates(period: Period): { dateFrom: string; dateTo: string } {
  const now = new Date();
  const dateTo = now.toISOString().slice(0, 10);
  let dateFrom: string;

  switch (period) {
    case '7d':
      dateFrom = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
      break;
    case '30d':
      dateFrom = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
      break;
    case 'mtd':
      dateFrom = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      break;
    case 'qtd': {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      dateFrom = `${now.getFullYear()}-${String(qMonth + 1).padStart(2, '0')}-01`;
      break;
    }
    case 'ytd':
      dateFrom = `${now.getFullYear()}-01-01`;
      break;
  }

  return { dateFrom, dateTo };
}

function StatusBar({ label, count, total, colorClass }: { label: string; count: number; total: number; colorClass: string }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-24 text-sm text-muted-foreground">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full transition-all', colorClass)}
          style={{ width: `${pct}%`, minWidth: count > 0 ? 4 : 0 }}
        />
      </div>
      <span className="w-10 text-right text-sm font-semibold">{count}</span>
    </div>
  );
}

function StatCard({
  Icon,
  iconClass,
  value,
  label,
  trend,
  subtext,
}: {
  Icon: typeof TrendingUp;
  iconClass: string;
  value: React.ReactNode;
  label: string;
  trend?: { Icon: typeof TrendingUp; cls: string; text: string } | null;
  subtext?: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', iconClass)}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-3 text-2xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 text-sm text-muted-foreground">{label}</div>
      {trend && (
        <div className={cn('mt-1 flex items-center gap-1 text-xs', trend.cls)}>
          <trend.Icon className="h-3 w-3" />
          {trend.text}
        </div>
      )}
      {subtext && <div className="mt-1 text-xs text-muted-foreground">{subtext}</div>}
    </Card>
  );
}

export default function VNextReportsDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<Period>('30d');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const { dateFrom, dateTo } = periodDates(period);
    fetch(`${API_URL}/api/v1/reports/dashboard?dateFrom=${dateFrom}&dateTo=${dateTo}`)
      .then(r => r.json())
      .then(json => {
        if (!cancelled) {
          setData(json.data);
          setError('');
        }
      })
      .catch(err => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period]);

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {error || 'Échec du chargement du tableau de bord'}
      </div>
    );
  }

  const { shipments, orders, issues, financial, invoices, trends } = data;

  const shipTrend = trendInfo(trends.shipmentCountChange);
  const revTrend = trendInfo(trends.revenueChange);
  const marginTrend = trendInfo(trends.marginChange);
  const orderTrend = trendInfo(trends.orderCountChange);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Tableau de bord</h1>
          <p className="mt-1 text-sm text-muted-foreground">{data.periodLabel}</p>
        </div>
        <Tabs value={period} onValueChange={v => setPeriod(v as Period)}>
          <TabsList>
            <TabsTrigger value="7d">7 jours</TabsTrigger>
            <TabsTrigger value="30d">30 jours</TabsTrigger>
            <TabsTrigger value="mtd">Mois</TabsTrigger>
            <TabsTrigger value="qtd">Trimestre</TabsTrigger>
            <TabsTrigger value="ytd">Année</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Row 1: Shipment stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          Icon={Truck}
          iconClass="bg-primary/10 text-primary"
          value={shipments.total}
          label="Total voyages"
          trend={shipTrend}
        />
        <StatCard
          Icon={Plane}
          iconClass="bg-info/15 text-info"
          value={shipments.inTransit}
          label="En transit"
        />
        <StatCard
          Icon={Warehouse}
          iconClass="bg-warning/15 text-warning"
          value={shipments.atLocations}
          label="Prêts au départ"
        />
        <StatCard
          Icon={CheckCircle2}
          iconClass="bg-success/15 text-success"
          value={shipments.complete}
          label="Terminés"
        />
      </div>

      {/* Row 2: Financial stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          Icon={ScrollText}
          iconClass="bg-primary/10 text-primary"
          value={orders.total}
          label="Total commandes"
          trend={orderTrend}
        />
        <StatCard
          Icon={TrendingUp}
          iconClass="bg-success/15 text-success"
          value={formatCents(financial.totalRevenueCents)}
          label="Chiffre d’affaires"
          trend={revTrend}
        />
        <StatCard
          Icon={CreditCard}
          iconClass="bg-destructive/10 text-destructive"
          value={formatCents(financial.totalCostCents)}
          label="Coûts engagés"
        />
        <StatCard
          Icon={TrendingUp}
          iconClass={cn(
            financial.marginPercent >= 10 ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning',
          )}
          value={
            <>
              {formatCents(financial.totalMarginCents)}{' '}
              <span className="text-sm font-normal">({financial.marginPercent}%)</span>
            </>
          }
          label="Marge"
          trend={marginTrend}
        />
      </div>

      {/* Row 3: Invoices & Issues */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          Icon={Receipt}
          iconClass="bg-info/15 text-info"
          value={invoices.outstanding}
          label="Factures impayées"
          subtext={formatCents(invoices.totalBalanceCents)}
        />
        <StatCard
          Icon={Clock}
          iconClass="bg-destructive/10 text-destructive"
          value={invoices.overdueCount}
          label="En retard"
          subtext={<span className="text-destructive">{formatCents(invoices.overdueBalanceCents)}</span>}
        />
        <StatCard
          Icon={Bug}
          iconClass="bg-warning/15 text-warning"
          value={issues.open + issues.inProgress}
          label="Incidents actifs"
          subtext={`${issues.open} ouvert${issues.open > 1 ? 's' : ''}, ${issues.inProgress} en cours`}
        />
        <StatCard
          Icon={issues.critical > 0 ? AlertTriangle : ShieldCheck}
          iconClass={cn(
            issues.critical > 0 ? 'bg-destructive/10 text-destructive' : 'bg-success/15 text-success',
          )}
          value={issues.critical}
          label="Incidents critiques"
        />
      </div>

      {/* Action queue */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-base">À traiter maintenant</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Priorités opérationnelles et financières</p>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            {
              label: 'Incidents critiques',
              value: issues.critical,
              hint: issues.critical > 0 ? 'Nécessite une action immédiate' : 'Aucun incident critique',
              to: '/issues',
              icon: AlertTriangle,
              tone: issues.critical > 0 ? 'text-destructive bg-destructive/10' : 'text-success bg-success/15',
            },
            {
              label: 'Incidents actifs',
              value: issues.open + issues.inProgress,
              hint: `${issues.open} ouvert${issues.open > 1 ? 's' : ''}, ${issues.inProgress} en cours`,
              to: '/issues',
              icon: Bug,
              tone: (issues.open + issues.inProgress) > 0 ? 'text-warning bg-warning/15' : 'text-success bg-success/15',
            },
            {
              label: 'Factures en retard',
              value: invoices.overdueCount,
              hint: formatCents(invoices.overdueBalanceCents) + ' en retard',
              to: '/finance/invoices',
              icon: Clock,
              tone: invoices.overdueCount > 0 ? 'text-destructive bg-destructive/10' : 'text-success bg-success/15',
            },
            {
              label: 'Factures impayées',
              value: invoices.outstanding,
              hint: formatCents(invoices.totalBalanceCents) + ' de solde',
              to: '/finance/invoices',
              icon: Receipt,
              tone: invoices.outstanding > 0 ? 'text-info bg-info/15' : 'text-success bg-success/15',
            },
            {
              label: 'Voyages à facturer',
              value: financial.notInvoiced,
              hint: 'Non encore facturés',
              to: '/finance/invoices',
              icon: FileWarning,
              tone: financial.notInvoiced > 0 ? 'text-warning bg-warning/15' : 'text-success bg-success/15',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                to={item.to}
                className="flex items-center justify-between gap-4 rounded-lg border p-3 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-md', item.tone)}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{item.label}</div>
                    <div className="text-xs text-muted-foreground truncate">{item.hint}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-lg font-semibold">{item.value}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>

      {/* Two-column detail grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Statut des voyages</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusBar label="Brouillon" count={shipments.byStatus['draft'] || 0} total={shipments.total} colorClass="bg-muted-foreground" />
            <StatusBar label="Prêt" count={shipments.byStatus['ready'] || 0} total={shipments.total} colorClass="bg-warning" />
            <StatusBar label="En cours" count={shipments.byStatus['in_progress'] || 0} total={shipments.total} colorClass="bg-primary" />
            <StatusBar label="Terminé" count={shipments.byStatus['complete'] || 0} total={shipments.total} colorClass="bg-success" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Statut de livraison des commandes</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusBar label="Sans mouvement" count={orders.byDeliveryStatus['not_moving'] || 0} total={orders.total} colorClass="bg-muted-foreground" />
            <StatusBar label="En transit" count={orders.byDeliveryStatus['in_transit'] || 0} total={orders.total} colorClass="bg-primary" />
            <StatusBar label="Livrée" count={orders.byDeliveryStatus['delivered'] || 0} total={orders.total} colorClass="bg-success" />
            <StatusBar label="Exception" count={orders.byDeliveryStatus['exception'] || 0} total={orders.total} colorClass="bg-destructive" />
            <StatusBar label="Annulée" count={orders.byDeliveryStatus['cancelled'] || 0} total={orders.total} colorClass="bg-warning" />
          </CardContent>
        </Card>
      </div>

      {/* Billing Pipeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cycle de facturation</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-md bg-muted/30 p-4 text-center">
              <div className="text-3xl font-bold tracking-tight text-warning">{financial.notInvoiced}</div>
              <div className="mt-1 text-sm text-muted-foreground">Non facturé</div>
            </div>
            <div className="rounded-md bg-muted/30 p-4 text-center">
              <div className="text-3xl font-bold tracking-tight text-info">{financial.invoiced}</div>
              <div className="mt-1 text-sm text-muted-foreground">Facturé</div>
            </div>
            <div className="rounded-md bg-muted/30 p-4 text-center">
              <div className="text-3xl font-bold tracking-tight text-success">{financial.paid}</div>
              <div className="mt-1 text-sm text-muted-foreground">Payé</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
