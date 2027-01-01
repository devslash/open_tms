import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Download,
  ExternalLink,
  Inbox,
  Info,
  Loader2,
  Package,
  Percent,
  Plus,
  Truck,
} from 'lucide-react';

import { API_URL } from '../api';
import { GradientText } from '@/components/brand/GradientText';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { DonutChart } from '@/components/visuals/DonutChart';
import { useTheme } from '@/ThemeProvider';

function FleetHeroIllustration(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 520 320" fill="none" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="heroRoad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="hsl(var(--shadcn-primary))" stopOpacity="0.25" />
          <stop offset="100%" stopColor="hsl(var(--shadcn-accent))" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <rect x="20" y="20" width="480" height="280" rx="28" fill="url(#heroRoad)" />
      <circle cx="410" cy="86" r="46" fill="hsl(var(--shadcn-primary))" fillOpacity="0.10" />
      <circle cx="448" cy="72" r="18" fill="hsl(var(--shadcn-accent))" fillOpacity="0.18" />
      <path d="M70 240C130 210 170 255 230 220C290 185 330 130 420 150" stroke="hsl(var(--shadcn-primary))" strokeWidth="4" strokeLinecap="round" strokeDasharray="10 10" />
      <circle cx="70" cy="240" r="8" fill="hsl(var(--shadcn-success))" />
      <circle cx="230" cy="220" r="8" fill="hsl(var(--shadcn-warning))" />
      <circle cx="420" cy="150" r="8" fill="hsl(var(--shadcn-primary))" />
      <path d="M58 228h24l6 10h-36z" fill="hsl(var(--shadcn-success))" fillOpacity="0.18" />
      <g transform="translate(150 118)">
        <rect x="0" y="28" width="132" height="58" rx="10" fill="hsl(var(--shadcn-card))" stroke="hsl(var(--shadcn-border))" />
        <path d="M132 48h38l24 28v10h-62z" fill="hsl(var(--shadcn-primary))" fillOpacity="0.20" stroke="hsl(var(--shadcn-primary))" strokeWidth="2" />
        <rect x="146" y="56" width="28" height="18" rx="4" fill="hsl(var(--shadcn-background))" stroke="hsl(var(--shadcn-primary))" strokeOpacity="0.5" />
        <circle cx="42" cy="94" r="16" fill="hsl(var(--shadcn-foreground))" fillOpacity="0.12" stroke="hsl(var(--shadcn-foreground))" strokeOpacity="0.45" strokeWidth="4" />
        <circle cx="150" cy="94" r="16" fill="hsl(var(--shadcn-foreground))" fillOpacity="0.12" stroke="hsl(var(--shadcn-foreground))" strokeOpacity="0.45" strokeWidth="4" />
        <path d="M16 44h34M16 58h24" stroke="hsl(var(--shadcn-primary))" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="78" y="8" width="46" height="20" rx="10" fill="hsl(var(--shadcn-success))" fillOpacity="0.18" />
        <text x="101" y="22" textAnchor="middle" fontSize="10" fontFamily="Inter, sans-serif" fill="hsl(var(--shadcn-success))">EN ROUTE</text>
      </g>
      <g transform="translate(332 200)">
        <rect x="0" y="0" width="128" height="72" rx="14" fill="hsl(var(--shadcn-card))" stroke="hsl(var(--shadcn-border))" />
        <text x="16" y="24" fontSize="11" fontFamily="Inter, sans-serif" fill="hsl(var(--shadcn-muted-foreground))">Livraison estimée</text>
        <text x="16" y="48" fontSize="20" fontFamily="Inter, sans-serif" fontWeight="700" fill="hsl(var(--shadcn-foreground))">98.4%</text>
        <path d="M86 50l10-10 8 6 14-20" stroke="hsl(var(--shadcn-success))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform="translate(44 58)">
        <rect x="0" y="0" width="148" height="82" rx="14" fill="hsl(var(--shadcn-card))" stroke="hsl(var(--shadcn-border))" />
        <text x="16" y="24" fontSize="11" fontFamily="Inter, sans-serif" fill="hsl(var(--shadcn-muted-foreground))">Tour du jour</text>
        <text x="16" y="48" fontSize="18" fontFamily="Inter, sans-serif" fontWeight="700" fill="hsl(var(--shadcn-foreground))">12 arrêts</text>
        <circle cx="116" cy="42" r="18" fill="hsl(var(--shadcn-primary))" fillOpacity="0.12" />
        <path d="M109 42l5 5 10-12" stroke="hsl(var(--shadcn-primary))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

interface Shipment {
  id: string;
  status?: string;
  referenceNumber?: string;
  reference?: string;
  originCity?: string;
  originState?: string;
  destinationCity?: string;
  destinationState?: string;
  createdAt?: string;
}

interface Order {
  id: string;
  status?: string;
  deliveryStatus?: string;
  deliveredAt?: string | null;
  requestedDeliveryDate?: string | null;
  createdAt?: string;
}

interface Issue {
  id: string;
  title?: string;
  status?: string;
  priority?: string;
  sourceEntityId?: string;
  createdAt?: string;
}

interface SlaSummary {
  active: number;
  warning: number;
  breached: number;
  met: number;
  total: number;
}

const STATUS_VARIANT = {
  draft: 'muted',
  ready: 'warning',
  in_progress: 'info',
  complete: 'success',
} as const;

const STATUS_LABEL: Record<string, string> = {
  draft: 'Brouillon',
  ready: 'Prêt',
  in_progress: 'En cours',
  complete: 'Terminé',
};

function statusToBadge(status?: string) {
  if (!status) return { label: 'Inconnu', variant: 'muted' as const };
  const variant = (STATUS_VARIANT as Record<string, string>)[status] ?? 'muted';
  const label = STATUS_LABEL[status] ?? status;
  return { label, variant: variant as 'success' | 'info' | 'warning' | 'muted' };
}

function relativeTime(iso?: string): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `il y a ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `il y a ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return `il y a ${days} j`;
}

// Monday 00:00 (local) of the week containing `d`.
function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay(); // 0=Sun .. 6=Sat
  x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day));
  return x;
}

function inRange(iso: string | null | undefined, from: Date, to: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= from.getTime() && t <= to.getTime();
}

export default function VNextDashboard() {
  const navigate = useNavigate();
  const { systemName } = useTheme();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [slaSummary, setSlaSummary] = useState<SlaSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      try {
        const [shipRes, ordRes] = await Promise.all([
          fetch(`${API_URL}/api/v1/shipments`),
          fetch(`${API_URL}/api/v1/orders`),
        ]);
        if (!shipRes.ok) throw new Error('Échec du chargement des voyages');
        if (!ordRes.ok) throw new Error('Échec du chargement des commandes');
        const shipJson = await shipRes.json();
        const ordJson = await ordRes.json();
        if (!cancelled) {
          setShipments(shipJson.data || []);
          setOrders(ordJson.data || []);
        }
        fetch(`${API_URL}/api/v1/issues`)
          .then(r => r.json())
          .then(json => {
            if (!cancelled) setIssues(json.data || []);
          })
          .catch(() => {});
        fetch(`${API_URL}/api/v1/sla/evaluations/summary`)
          .then(r => r.json())
          .then(json => {
            if (!cancelled) setSlaSummary(json.data || null);
          })
          .catch(() => {});
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Échec du chargement des données');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
        <h3 className="text-lg font-medium">Chargement…</h3>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-destructive">
        <CircleAlert className="h-8 w-8" />
        <h3 className="text-lg font-medium">Erreur</h3>
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  // ── This-week window (Monday 00:00 → now) ──────────────────────────────
  const now = new Date();
  const weekStart = startOfWeek(now);
  const weekEnd = new Date(startOfWeek(now).getTime() + 7 * 86400000 - 1); // Sunday 23:59:59.999

  const shipmentsThisWeek = shipments.filter(s => inRange(s.createdAt, weekStart, now));
  const ordersThisWeek = orders.filter(o => inRange(o.createdAt, weekStart, now));
  // Current status mix across ALL shipments, not just ones created this week —
  // "in progress" / "complete" describe a shipment's present state, so scoping
  // them to this week's creations would hide the bulk of what's actually active.
  const inProgressCount = shipments.filter(s => s.status === 'in_progress').length;
  const completedCount = shipments.filter(s => s.status === 'complete').length;
  const deliveredThisWeek = orders.filter(o => inRange(o.deliveredAt, weekStart, now));
  const exceptionsThisWeek = issues.filter(i => inRange(i.createdAt, weekStart, now));

  // Open issues are a standing worklist, not week-scoped — keep showing current ones.
  const activeIssues = issues
    .filter(i => i.status === 'open' || i.status === 'in_progress')
    .slice(0, 5);

  // Real on-time rate: of orders delivered THIS WEEK with a requested date,
  // the share that arrived on or before that date. Null when nothing measurable yet.
  const measurableDeliveries = deliveredThisWeek.filter(o => o.requestedDeliveryDate);
  const onTimeCount = measurableDeliveries.filter(
    o => new Date(o.deliveredAt!).getTime() <= new Date(o.requestedDeliveryDate!).getTime(),
  ).length;
  const onTimeRate = measurableDeliveries.length > 0
    ? ((onTimeCount / measurableDeliveries.length) * 100).toFixed(1)
    : null;
  const onTimeTone = onTimeRate === null
    ? 'primary'
    : parseFloat(onTimeRate) >= 95 ? 'success' : parseFloat(onTimeRate) >= 85 ? 'warning' : 'danger';

  const recentShipments = [...shipmentsThisWeek]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 5);

  const fmtDay = (d: Date) => d.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' });
  const weekLabel = `Cette semaine · ${fmtDay(weekStart)} – ${fmtDay(weekEnd)}`;

  // No real activity this week → frosted "awaiting data" view rather than a wall of zeros.
  const noActivityThisWeek =
    shipmentsThisWeek.length === 0 &&
    ordersThisWeek.length === 0 &&
    deliveredThisWeek.length === 0 &&
    exceptionsThisWeek.length === 0;

  const stats = [
    { label: 'Voyages créés', value: shipmentsThisWeek.length, icon: Truck, tone: 'primary', onClick: () => navigate('/shipments') },
    { label: 'Commandes créées', value: ordersThisWeek.length, icon: Package, tone: 'accent', onClick: () => navigate('/orders') },
    { label: 'En cours', value: inProgressCount, icon: Truck, tone: 'warning', onClick: () => navigate('/shipments') },
    { label: 'Terminés', value: completedCount, icon: CheckCircle2, tone: 'success', onClick: () => navigate('/shipments') },
    { label: 'Livraison à l’heure', value: onTimeRate === null ? '—' : `${onTimeRate}%`, icon: Percent, tone: onTimeTone },
  ];

  const tones = {
    primary: 'bg-primary/10 text-primary',
    accent: 'bg-accent/15 text-accent',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-destructive/15 text-destructive',
  };

  const pageHeader = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{weekLabel}</div>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          <GradientText>Tableau de bord</GradientText>
        </h1>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" disabled={noActivityThisWeek}>
          <Download className="h-4 w-4" />
          Exporter
        </Button>
        <Button variant="gradient" onClick={() => navigate('/shipments/create')}>
          <Plus className="h-4 w-4" />
          Nouveau voyage
        </Button>
      </div>
    </div>
  );

  if (noActivityThisWeek) {
    return (
      <div className="space-y-8">
        {pageHeader}
        <div className="relative">
          {/* Faint placeholder scaffold behind the frosted panel */}
          <div className="pointer-events-none select-none space-y-8 opacity-40 blur-[3px]" aria-hidden="true">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[Truck, Package, Truck, CheckCircle2, Percent].map((Icon, i) => (
                <Card key={i}>
                  <CardContent className="p-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="mt-4 text-3xl font-bold tracking-tight text-muted-foreground">--</div>
                    <div className="mt-1 h-3 w-24 rounded bg-muted" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2"><CardContent className="h-64" /></Card>
              <Card><CardContent className="h-64" /></Card>
            </div>
          </div>

          {/* Frosted overlay */}
          <div className="absolute inset-0 flex items-start justify-center pt-16">
            <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border/60 bg-background/60 px-10 py-12 text-center shadow-lg backdrop-blur-md">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Inbox className="h-7 w-7" />
              </div>
              <h2 className="text-xl font-semibold">En attente de données cette semaine</h2>
              <p className="text-sm text-muted-foreground">
                Aucun mouvement enregistré depuis le {fmtDay(weekStart)}. Dès que des voyages,
                commandes et exceptions sont créés cette semaine, vos indicateurs apparaîtront
                ici automatiquement.
              </p>
              <Button variant="gradient" className="mt-2" onClick={() => navigate('/shipments/create')}>
                <Plus className="h-4 w-4" />
                Créer votre premier voyage
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const openIssuesCount = issues.filter(i => i.status === 'open' || i.status === 'in_progress').length;
  const readyCount = shipments.filter(s => s.status === 'ready').length;
  const completionRate = shipments.length > 0 ? Math.round((completedCount / shipments.length) * 100) : 0;

  return (
    <div className="tms-fade-up space-y-8">
      {pageHeader}

      <Card className="overflow-hidden border-primary/15 bg-gradient-to-br from-primary/5 via-background to-accent/5">
        <CardContent className="p-0">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div className="p-6 md:p-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-background/80 px-3 py-1 text-xs font-semibold text-primary">
                <Truck className="h-3.5 w-3.5" />
                Vue opérationnelle {systemName}
              </div>
              <h2 className="mt-4 max-w-xl text-2xl font-bold tracking-tight md:text-3xl">
                {inProgressCount > 0
                  ? `${inProgressCount} voyage${inProgressCount > 1 ? 's' : ''} en cours, ${openIssuesCount} incident${openIssuesCount > 1 ? 's' : ''} à suivre.`
                  : `Votre activité transport, centralisée et prête à piloter.`}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                {shipmentsThisWeek.length > 0
                  ? `${shipmentsThisWeek.length} voyage${shipmentsThisWeek.length > 1 ? 's' : ''} créé${shipmentsThisWeek.length > 1 ? 's' : ''} cette semaine, dont ${completedCount} terminé${completedCount > 1 ? 's' : ''} au total. Concentrez-vous sur les actions qui débloquent vos livraisons.`
                  : `Aucun nouveau voyage cette semaine pour le moment. Les indicateurs ci-dessous reflètent l’état actuel de vos opérations.`}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button variant="gradient" onClick={() => navigate('/shipments/create')}>
                  <Plus className="h-4 w-4" />
                  Planifier un voyage
                </Button>
                <Button variant="outline" onClick={() => navigate('/orders')}>
                  Voir les commandes
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border/60 bg-background/80 p-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Prêts au départ</div>
                  <div className="mt-2 text-2xl font-bold">{readyCount}</div>
                  <p className="mt-1 text-xs text-muted-foreground">Voyages prêts à être lancés.</p>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/80 p-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Incidents ouverts</div>
                  <div className="mt-2 text-2xl font-bold">{openIssuesCount}</div>
                  <p className="mt-1 text-xs text-muted-foreground">Points à traiter en priorité.</p>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/80 p-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Taux de complétion</div>
                  <div className="mt-2 text-2xl font-bold">{completionRate}%</div>
                  <p className="mt-1 text-xs text-muted-foreground">Part des voyages terminés.</p>
                </div>
              </div>
            </div>
            <div className="relative px-6 pb-6 lg:p-8">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,hsl(var(--shadcn-primary)/0.12),transparent_45%)]" />
              <FleetHeroIllustration className="relative mx-auto h-auto w-full max-w-[560px]" />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="tms-lift cursor-pointer hover:border-primary/40" onClick={() => navigate('/tracking')}>
          <CardContent className="flex items-start gap-4 p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold">Suivi en direct</div>
              <p className="mt-1 text-sm text-muted-foreground">Visualisez les positions, les arrêts et l’avancement des tournées.</p>
            </div>
          </CardContent>
        </Card>
        <Card className="tms-lift cursor-pointer hover:border-primary/40" onClick={() => navigate('/issues')}>
          <CardContent className="flex items-start gap-4 p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold">Gestion des incidents</div>
              <p className="mt-1 text-sm text-muted-foreground">Traitez les exceptions avant qu’elles n’impactent vos clients.</p>
            </div>
          </CardContent>
        </Card>
        <Card className="tms-lift cursor-pointer hover:border-primary/40" onClick={() => navigate('/finance/invoices')}>
          <CardContent className="flex items-start gap-4 p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold">Facturation maîtrisée</div>
              <p className="mt-1 text-sm text-muted-foreground">Passez du voyage livré à la facture sans rupture d’information.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="tms-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map(stat => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className={cn('tms-lift', stat.onClick ? 'cursor-pointer hover:border-primary/40' : '')}>
              <button
                type="button"
                onClick={stat.onClick ?? undefined}
                disabled={!stat.onClick}
                className="block w-full text-left disabled:cursor-default"
              >
                <CardContent className="p-6">
                  <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', tones[stat.tone as keyof typeof tones])}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="mt-4 text-3xl font-bold tracking-tight">{stat.value}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
                </CardContent>
              </button>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Voyages récents</CardTitle>
              <CardDescription>Créés cette semaine.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/shipments')}>
              Tout voir
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Separator />
            {recentShipments.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                Aucun voyage créé cette semaine
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Voyage</TableHead>
                    <TableHead>Trajet</TableHead>
                    <TableHead>Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentShipments.map(s => {
                    const badge = statusToBadge(s.status);
                    const origin = s.originCity && s.originState ? `${s.originCity}, ${s.originState}` : s.originCity || '—';
                    const dest = s.destinationCity && s.destinationState ? `${s.destinationCity}, ${s.destinationState}` : s.destinationCity || '—';
                    return (
                      <TableRow
                        key={s.id}
                        onClick={() => navigate(`/shipments/${s.id}`)}
                        className="cursor-pointer"
                      >
                        <TableCell className="font-mono text-sm font-semibold">
                          {s.reference || s.referenceNumber || `SHP-${s.id}`}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">{origin}</div>
                          <div className="text-xs text-muted-foreground">vers {dest}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Incidents actifs</CardTitle>
              <CardDescription>Exceptions ouvertes en attente de traitement.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/issues')}>
              Voir le tableau
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeIssues.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">Aucun incident actif</div>
            ) : (
              activeIssues.map(issue => {
                const sev = (() => {
                  if (issue.priority === 'critical' || issue.priority === 'high') return 'destructive';
                  if (issue.priority === 'medium') return 'warning';
                  return 'info';
                })();
                const tone = {
                  destructive: 'border-destructive/30 bg-destructive/5 text-destructive',
                  warning: 'border-warning/30 bg-warning/5 text-warning',
                  info: 'border-info/30 bg-info/5 text-info',
                }[sev];
                const SevIcon = sev === 'destructive' ? AlertTriangle : sev === 'warning' ? AlertTriangle : Info;
                return (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => navigate(`/issues/${issue.id}`)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-md border p-3 text-left transition-colors',
                      tone,
                    )}
                  >
                    <SevIcon className="h-4 w-4 shrink-0" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-foreground">{issue.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {issue.sourceEntityId || '—'} &middot; {relativeTime(issue.createdAt)}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {slaSummary && slaSummary.total > 0 && (
        <Card className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => navigate('/sla')}>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Santé SLA</CardTitle>
            <ExternalLink className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-4 gap-4 text-center">
              {[
                { label: 'Actifs', value: slaSummary.active, color: 'text-info' },
                { label: 'À surveiller', value: slaSummary.warning, color: 'text-warning' },
                { label: 'Dépassés', value: slaSummary.breached, color: 'text-destructive' },
                { label: 'Respectés', value: slaSummary.met, color: 'text-success' },
              ].map(s => (
                <div key={s.label}>
                  <div className={cn('text-3xl font-bold tracking-tight', s.color)}>{s.value}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{s.label}</div>
                </div>
              ))}
            </div>
            {slaSummary.breached > 0 && (
              <div className="mt-4 flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4" />
                {slaSummary.breached} SLA dépassé{slaSummary.breached > 1 ? 's' : ''} - cliquez pour voir le détail
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Performance de livraison</CardTitle>
            <CardDescription>Répartition actuelle de tous les voyages.</CardDescription>
          </CardHeader>
          <CardContent>
            <DonutChart
              segments={[
                { label: 'Terminés', value: completedCount, strokeClass: 'stroke-success', dotClass: 'bg-success' },
                { label: 'En cours', value: inProgressCount, strokeClass: 'stroke-warning', dotClass: 'bg-warning' },
                { label: 'Autres', value: Math.max(0, shipments.length - completedCount - inProgressCount), strokeClass: 'stroke-destructive', dotClass: 'bg-destructive' },
              ]}
              centerValue={shipments.length}
              centerLabel="voyages"
            />
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Priorités opérationnelles</CardTitle>
            <CardDescription>Les actions qui font gagner du temps aujourd’hui.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium">Voyages à surveiller</div>
                  <p className="mt-1 text-xs text-muted-foreground">Contrôlez les voyages en cours et les retards potentiels.</p>
                </div>
                <Badge variant="info">{inProgressCount}</Badge>
              </div>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium">Incidents à traiter</div>
                  <p className="mt-1 text-xs text-muted-foreground">Réduisez l’impact client en traitant les exceptions rapidement.</p>
                </div>
                <Badge variant={openIssuesCount > 0 ? 'warning' : 'success'}>{openIssuesCount}</Badge>
              </div>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium">Prêts à facturer / lancer</div>
                  <p className="mt-1 text-xs text-muted-foreground">Les voyages prêts peuvent être lancés ou suivis de près.</p>
                </div>
                <Badge variant="muted">{readyCount}</Badge>
              </div>
            </div>
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4">
              <div className="text-sm font-medium">Prochaine action recommandée</div>
              <p className="mt-1 text-sm text-muted-foreground">
                {openIssuesCount > 0
                  ? `Traitez d’abord les ${openIssuesCount} incident${openIssuesCount > 1 ? 's' : ''} ouvert${openIssuesCount > 1 ? 's' : ''} pour sécuriser les livraisons en cours.`
                  : readyCount > 0
                    ? `${readyCount} voyage${readyCount > 1 ? 's' : ''} prêt${readyCount > 1 ? 's' : ''} au départ : lancez-les pour maintenir le flux.`
                    : `Aucune action urgente détectée. Vérifiez les prochaines commandes à planifier.`}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
