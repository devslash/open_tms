import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BatteryFull,
  Bot,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  CreditCard,
  Crosshair,
  Download,
  Edit,
  Eye,
  FileText,
  Globe,
  Handshake,
  Inbox,
  Info,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  MoreVertical,
  Package,
  Pause,
  Pen,
  Pencil,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  SearchX,
  Share2,
  ShoppingBasket,
  Sparkles,
  Target,
  Thermometer,
  Timer,
  Trash2,
  Truck,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';

import { toast } from 'sonner';

import { API_URL } from '../api';
import { PrintButton, PrintFooter, PrintHeader } from '@/components/print/PrintDocument';
import { CountryFlag } from '@/components/CountryFlag';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { cn } from '@/lib/utils';
import { deliveryStatusLabel, deliveryStatusVariant } from '@/lib/orderDeliveryStatus';
import MapView from '../maps/Map';
import type { MapMarker, MapPolyline } from '../maps/types';
import { ShareShipmentDialog } from '../components/ShareShipmentDialog';
import { ShipmentShareLinksTab } from '../components/ShipmentShareLinksTab';
import { UploadDocumentDialog } from '../components/UploadDocumentDialog';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { getDeviceImageUrl } from './deviceImages';
import { getVehicleIllustration } from './vehicleIllustrations';
import {
  TimeSeriesChart,
  TelemetryPeriodFilter,
  readingsToSeries,
  computeTelemetryRange,
  TelemetryPeriodKey,
} from './TelemetryChart';
import ShipmentIssueActivity from './ShipmentIssueActivity';
import { NOTE_TAGS } from './VNextCreateShipment';
import { Label } from '@/components/ui/label';
import {
  SHIPMENT_STATUS_LABELS,
  allowedTransitions,
  canTransition,
  validateShipmentReadiness,
  SHIPMENT_FIELD_LABELS,
  SHIPMENT_EVENT_TYPES,
} from '@open-tms/shared';
import { shipmentEventLabelFr, stopTypeLabelFr } from '@/lib/fr';

const EQUIPMENT_TYPE_LABELS: Record<string, string> = {
  dryVan: 'Fourgon',
  reefer: 'Frigorifique',
  flatbed: 'Plateau',
  tanker: 'Citerne',
  intermodal: 'Intermodal',
};

const EMPTY_VALUE = '—';

function formatDateFr(value?: string | null): string {
  if (!value) return EMPTY_VALUE;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('fr-FR');
}

function formatDateTimeFr(value?: string | null): string {
  if (!value) return EMPTY_VALUE;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatMoneyFr(cents: number | null | undefined, currency?: string | null): string {
  const amount = ((cents ?? 0) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${amount} ${currency}` : amount;
}

function formatAddressFr(loc: any): string {
  if (!loc) return EMPTY_VALUE;
  const cityLine = [loc.postalCode, loc.city, loc.state].filter(Boolean).join(' ');
  return [loc.address1, loc.address2, cityLine, loc.country].filter(Boolean).join(', ') || EMPTY_VALUE;
}

function formatWindowFr(start?: string | null, end?: string | null): string {
  if (!start && !end) return EMPTY_VALUE;
  if (start && end) return `${formatDateTimeFr(start)} – ${formatDateTimeFr(end)}`;
  return start ? `À partir du ${formatDateTimeFr(start)}` : `Jusqu’au ${formatDateTimeFr(end)}`;
}

// Translate the backend's BOL readiness reasons (free-form English sentences) for the UI.
function bolReadinessLabel(message: string): string {
  const fixed: Record<string, string> = {
    'Shipment origin (shipper) is not set': 'L’origine du voyage (expéditeur) n’est pas renseignée',
    'Shipment destination (consignee) is not set': 'La destination du voyage (destinataire) n’est pas renseignée',
    'No orders are attached to the shipment': 'Aucune commande n’est rattachée au voyage',
    'The attached orders have no line items (no goods to describe)': 'Les commandes rattachées n’ont pas de lignes (aucune marchandise à décrire)',
  };
  if (fixed[message]) return fixed[message];
  const lineMatch = message.match(/^(\d+) line item\(s\) missing a goods description$/);
  if (lineMatch) return `${lineMatch[1]} ligne(s) sans description de marchandise`;
  const qtyMatch = message.match(/^(\d+) line item\(s\) missing a quantity$/);
  if (qtyMatch) return `${qtyMatch[1]} ligne(s) sans quantité`;
  const weightMatch = message.match(/^(\d+) line item\(s\) missing a weight$/);
  if (weightMatch) return `${weightMatch[1]} ligne(s) sans poids`;
  return message;
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  bol: 'Connaissement (B/L)',
  customs: 'Formulaire douanier',
  label: 'Étiquette',
  attachment: 'Pièce jointe',
  rate_confirmation: 'Confirmation de tarif',
};

const CHARGE_CATEGORY_LABELS: Record<string, string> = {
  revenue: 'Revenu',
  cost: 'Coût',
};

const CHARGE_TYPE_LABELS: Record<string, string> = {
  linehaul: 'Transport',
  fuel: 'Carburant',
  accessorial: 'Prestation annexe',
  accessorials: 'Prestations annexes',
  detention: 'Immobilisation',
  lumper: 'Manutention',
  mileage: 'Kilométrage',
  flat: 'Forfait',
  percentage: 'Pourcentage',
  hourly: 'Horaire',
  other: 'Autre',
};

const CHARGE_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  approved: 'Approuvé',
  invoiced: 'Facturé',
  paid: 'Payé',
  written_off: 'Annulé',
  rejected: 'Rejeté',
};

const TRACKING_STATUS_LABELS: Record<string, string> = {
  delivered: 'Livré',
  in_transit: 'En transit',
  out_for_delivery: 'En cours de livraison',
  exception: 'Exception',
  info_received: 'Information reçue',
  return_to_sender: 'Retour à l’expéditeur',
  unknown: 'Inconnu',
};

// Maps a canonical lifecycle status to a Badge variant.
function shipmentStatusVariant(status: string): 'muted' | 'warning' | 'info' | 'success' {
  switch (status) {
    case 'ready': return 'warning';
    case 'in_progress': return 'info';
    case 'complete': return 'success';
    default: return 'muted'; // draft + anything unknown
  }
}

function shipmentStatusLabel(status: string): string {
  return SHIPMENT_STATUS_LABELS[status] ?? status;
}

// Percent of the pickup-to-delivery window elapsed, for the route progress bar.
type LatLngPoint = { lat: number; lng: number };

// The lane line follows the journey: origin, the stops in sequence, then the destination. The
// pickup and final drop usually sit on the origin and destination, so a point equal to the one
// before it is skipped.
function laneLinePoints(shipment: any, hasOrigin: boolean, hasDest: boolean): LatLngPoint[] {
  const stops = [...(shipment?.stops || [])]
    .filter((st: any) => st.location?.lat && st.location?.lng)
    .sort((a: any, b: any) => a.sequenceNumber - b.sequenceNumber)
    .map((st: any) => ({ lat: st.location.lat, lng: st.location.lng }));
  const points: LatLngPoint[] = [
    ...(hasOrigin ? [{ lat: shipment.origin.lat, lng: shipment.origin.lng }] : []),
    ...stops,
    ...(hasDest ? [{ lat: shipment.destination.lat, lng: shipment.destination.lng }] : []),
  ];
  return points.filter((p, i) => i === 0 || p.lat !== points[i - 1].lat || p.lng !== points[i - 1].lng);
}

function routeProgressPct(pickupDate?: string | null, deliveryDate?: string | null, status?: string): number {
  if (status === 'complete') return 100;
  if (!pickupDate || !deliveryDate) return 0;
  const start = new Date(pickupDate).getTime();
  const end = new Date(deliveryDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  const now = Date.now();
  return Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
}

// Hex colors used inside Leaflet HTML strings (cannot use Tailwind/var(--*))
const COLOR_INFO = '#3b82f6';
const COLOR_SUCCESS = '#22c55e';
const COLOR_WARNING = '#eab308';
const COLOR_DESTRUCTIVE = '#ef4444';
const COLOR_MUTED = '#94a3b8';
const COLOR_ROUTE = '#a855f7';
// Matches COLOR_PRIMARY in VNextShipmentMap.tsx — same "here's the shipment
// right now" color language on both the fleet map and this detail map.
const COLOR_PRIMARY = '#6366f1';

// ─── Financials Tab ─────────────────────────────────────────────────────
function FinancialsTab({ shipmentId, hasBol }: { shipmentId: string; hasBol: boolean }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/shipments/${shipmentId}/financials`)
      .then(r => r.json())
      .then(j => setData(j.data))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [shipmentId]);

  if (loading) return (
    <Card>
      <CardContent className="p-6">
        <p className="text-sm text-muted-foreground">Chargement des finances…</p>
      </CardContent>
    </Card>
  );

  // BUSINESS RULE: rate/margin data stays hidden until the load is sealed
  // (a BOL has been generated) so it isn't visible mid-negotiation or before
  // the shipment's contents/charges are finalized.
  if (!hasBol) {
    return (
      <Card>
          <CardHeader><CardTitle>Finances</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
            <Lock className="h-12 w-12 opacity-50" />
            <p>Les données financières seront disponibles une fois le chargement scellé.</p>
            <p className="text-sm">Générez un connaissement (B/L) depuis l’onglet Documents pour débloquer le revenu, les coûts et la marge.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data || (data.charges && data.charges.length === 0)) {
    return (
      <Card>
          <CardHeader><CardTitle>Finances</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
            <Wallet className="h-12 w-12 opacity-50" />
            <p>Aucun frais enregistré sur ce voyage pour le moment.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const fmtMoney = (c: number) => formatMoneyFr(c, data.currency);
  const margin = data.expectedRevenueCents - data.expectedCostCents;
  const marginPct = data.expectedRevenueCents > 0 ? Math.round((margin / data.expectedRevenueCents) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CreditCard className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{fmtMoney(data.expectedRevenueCents)}</div>
          <div className="mt-1 text-sm text-muted-foreground">Revenu prévu</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
            <Truck className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{fmtMoney(data.expectedCostCents)}</div>
          <div className="mt-1 text-sm text-muted-foreground">Coût prévu</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/15 text-success">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className={cn('mt-3 text-2xl font-bold tracking-tight', margin >= 0 ? 'text-success' : 'text-destructive')}>
            {fmtMoney(margin)} ({marginPct}%)
          </div>
          <div className="mt-1 text-sm text-muted-foreground">Marge</div>
        </Card>
      </div>

      <Card>
          <CardHeader><CardTitle className="text-base">Frais ({data.charges?.length || 0})</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead>
                <TableHead>Catégorie</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Montant</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data.charges || []).map((c: any) => (
                <TableRow key={c.id}>
                  <TableCell>{c.description}</TableCell>
                  <TableCell>
                    <Badge variant={c.chargeCategory === 'revenue' ? 'default' : 'warning'}>
                      {CHARGE_CATEGORY_LABELS[c.chargeCategory] || c.chargeCategory}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {CHARGE_TYPE_LABELS[c.chargeType] || (c.chargeType || '').replace(/_/g, ' ')}
                  </TableCell>
                  <TableCell>
                    <Badge variant={c.status === 'approved' ? 'success' : c.status === 'invoiced' ? 'info' : 'muted'}>
                      {CHARGE_STATUS_LABELS[c.status] || c.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium">{fmtMoney(c.amountCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Telemetry Tab ──────────────────────────────────────────────────────
const DEVICE_PURPOSE_LABELS: Record<string, string> = {
  cargo_condition: 'Conditions de fret',
  security: 'Sécurité et inviolabilité',
  location: 'Localisation',
  general: 'Général',
};

function TelemetryTab({ shipmentId, deviceAssignments }: { shipmentId: string; deviceAssignments: any[] }) {
  const [telemetry, setTelemetry] = useState<any>(null);
  const [tLoading, setTLoading] = useState(true);
  const [tError, setTError] = useState('');
  const [period, setPeriod] = useState<TelemetryPeriodKey>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const range = computeTelemetryRange(period, customFrom, customTo);

  const fetchTelemetry = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: '2000' });
      if (range.since) params.set('since', range.since);
      if (range.until) params.set('until', range.until);
      const res = await fetch(`${API_URL}/api/v1/shipments/${shipmentId}/telemetry?${params}`);
      if (!res.ok) throw new Error(`Échec du chargement de la télémétrie (${res.status})`);
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setTelemetry(json.data);
      setTError('');
    } catch (err: any) {
      setTError(err.message || 'Échec du chargement de la télémétrie');
    }
  }, [shipmentId, range.since, range.until]);

  useEffect(() => {
    let cancelled = false;
    setTLoading(true);
    fetchTelemetry().finally(() => { if (!cancelled) setTLoading(false); });
    return () => { cancelled = true; };
  }, [fetchTelemetry]);

  // Live refresh: opt-in, ≥30s, skipped while the tab is hidden — see
  // .claude/rules/realtime.md. This codebase has no WebSocket/SSE transport yet.
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (!document.hidden) fetchTelemetry();
    }, 30_000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchTelemetry]);

  const controlsRow = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <TelemetryPeriodFilter
        period={period}
        onPeriodChange={setPeriod}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
      />
      <Button
        variant={autoRefresh ? 'default' : 'outline'}
        size="sm"
        onClick={() => setAutoRefresh(prev => !prev)}
        title={autoRefresh ? 'Arrêter le rafraîchissement (30 s)' : 'Rafraîchir automatiquement (30 s)'}
      >
        {autoRefresh ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        {autoRefresh ? 'Direct' : 'Auto'}
      </Button>
    </div>
  );

  if (tError) {
    return (
      <div className="space-y-4">
        {controlsRow}
        <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <XCircle className="h-5 w-5" />
          {tError}
        </div>
      </div>
    );
  }

  if (tLoading || !telemetry) {
    return (
      <div className="space-y-4">
        {controlsRow}
        <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <h3 className="text-base font-medium">Chargement de la télémétrie…</h3>
        </div>
      </div>
    );
  }

  const readings: any[] = telemetry.readings || [];
  const alerts = readings.filter((r: any) => r.isAlert);
  const tempsWithValues = readings.filter((r: any) => r.temperature != null);
  const avgTemp = tempsWithValues.length > 0
    ? (tempsWithValues.reduce((sum: number, r: any) => sum + r.temperature, 0) / tempsWithValues.length).toFixed(1)
    : EMPTY_VALUE;
  const latestBattery = readings.length > 0 && readings[0].batteryLevel != null
    ? `${readings[0].batteryLevel}%`
    : EMPTY_VALUE;

  const deviceMap = new Map<string, any>();
  readings.forEach((r: any) => {
    if (r.device && r.device.id && !deviceMap.has(r.device.id)) {
      deviceMap.set(r.device.id, r.device);
    }
  });
  const trackerDevices = Array.from(deviceMap.values());

  const purposeByDeviceId = new Map<string, string>();
  (deviceAssignments || []).forEach((a: any) => {
    if (a.deviceId && a.purpose) purposeByDeviceId.set(a.deviceId, a.purpose);
  });

  const tempSeries = readingsToSeries(readings, 'temperature');
  const pressureSeries = readingsToSeries(readings, 'atmosphericPressure');
  const batterySeries = readingsToSeries(readings, 'batteryLevel');

  const thresholdReading = [...readings].reverse().find((r: any) => r.tempMin != null || r.tempMax != null);
  const tempBand = thresholdReading
    ? { min: thresholdReading.tempMin ?? null, max: thresholdReading.tempMax ?? null }
    : null;

  return (
    <div className="space-y-6">
      {controlsRow}

      {trackerDevices.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Appareils de suivi</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              {trackerDevices.map((dev: any) => {
                const imgUrl = getDeviceImageUrl(dev.model);
                const purpose = purposeByDeviceId.get(dev.id);
                return (
                  <div
                    key={dev.id}
                    className="flex min-w-[220px] items-center gap-3 rounded-md border border-border bg-muted/20 px-4 py-3"
                  >
                    {imgUrl ? (
                      <img src={imgUrl} alt={dev.model} className="h-10 w-10 shrink-0 object-contain" />
                    ) : (
                      <Package className="h-9 w-9 shrink-0 text-muted-foreground" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{dev.name || dev.displayId || 'Appareil'}</span>
                        {purpose && <Badge variant="muted">{DEVICE_PURPOSE_LABELS[purpose] || purpose}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {dev.model || 'Modèle inconnu'}{dev.displayId ? ` - ${dev.displayId}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Package className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{readings.length}</div>
          <div className="mt-1 text-sm text-muted-foreground">Mesures reçues</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{alerts.length}</div>
          <div className="mt-1 text-sm text-muted-foreground">Alertes</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Thermometer className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{avgTemp}{avgTemp !== '-' ? '°' : ''}</div>
          <div className="mt-1 text-sm text-muted-foreground">Température moyenne</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/15 text-success">
            <BatteryFull className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{latestBattery}</div>
          <div className="mt-1 text-sm text-muted-foreground">Dernière batterie</div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Température dans le temps</CardTitle></CardHeader>
          <CardContent>
            <TimeSeriesChart
              points={tempSeries}
              unit="°"
              band={tempBand}
              lineClassName="stroke-primary"
              pointClassName="fill-primary"
            />
            {tempBand && (tempBand.min != null || tempBand.max != null) && (
              <p className="mt-2 text-xs text-muted-foreground">
                La zone ombrée indique la plage acceptable
                {tempBand.min != null ? ` (${tempBand.min}°` : ' ('}
                {tempBand.max != null ? ` à ${tempBand.max}°)` : ')'}.
              </p>
            )}
          </CardContent>
        </Card>

        {pressureSeries.length >= 2 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Pression atmosphérique dans le temps</CardTitle></CardHeader>
            <CardContent>
              <TimeSeriesChart points={pressureSeries} unit=" hPa" lineClassName="stroke-warning" pointClassName="fill-warning" />
            </CardContent>
          </Card>
        )}

        {batterySeries.length >= 2 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Batterie dans le temps</CardTitle></CardHeader>
            <CardContent>
              <TimeSeriesChart points={batterySeries} unit="%" lineClassName="stroke-success" pointClassName="fill-success" />
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
          <CardHeader><CardTitle className="text-base">Dernières mesures</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Heure</TableHead>
                <TableHead>Temp.</TableHead>
                <TableHead>Pression</TableHead>
                <TableHead>Batterie</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Alerte</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {readings.slice(0, 25).map((r: any, i: number) => (
                <TableRow key={r.id || i}>
                  <TableCell className="text-sm">{r.eventTime ? new Date(r.eventTime).toLocaleString('fr-FR') : '-'}</TableCell>
                  <TableCell>{r.temperature != null ? `${r.temperature}°` : '-'}</TableCell>
                  <TableCell>{r.atmosphericPressure != null ? `${r.atmosphericPressure} hPa` : '-'}</TableCell>
                  <TableCell>{r.batteryLevel != null ? `${r.batteryLevel}%` : '-'}</TableCell>
                  <TableCell className="text-xs">
                    {r.lat != null && r.lng != null ? (
                      <span>
                        {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                        {(r.locationType || r.locationAccuracy != null) && (
                          <span className="text-muted-foreground">
                            {' · '}{r.locationType || 'fix'}{r.locationAccuracy != null ? ` ±${Math.round(r.locationAccuracy)}m` : ''}
                          </span>
                        )}
                      </span>
                    ) : '-'}
                  </TableCell>
                  <TableCell>
                    {r.isAlert
                      ? <Badge variant="destructive">Alerte</Badge>
                      : <span className="text-xs text-muted-foreground">-</span>}
                  </TableCell>
                </TableRow>
              ))}
              {readings.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">Aucune mesure disponible</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Cargo Tab ─────────────────────────────────────────────────────────
interface CargoManifest {
  shipmentId: string;
  stops: Array<{
    stopId: string;
    sequenceNumber: number;
    locationName: string;
    stopType: string;
    purpose?: string | null;
    label?: string | null;
    status: string;
    expectedUnits: ManifestUnit[];
    scannedUnits: ManifestUnit[];
    discrepancies: CargoDiscrepancy[];
  }>;
  unassignedUnits: ManifestUnit[];
  totalExpected: number;
  totalScanned: number;
  totalDiscrepancies: number;
}

interface ManifestUnit {
  id: string;
  identifier: string;
  unitType: string;
  barcode: string | null;
  condition: string;
  currentStopId: string | null;
  orderId: string;
  orderNumber: string;
  lineItemCount: number;
  lastScannedAt: string | null;
}

interface CargoDiscrepancy {
  id: string;
  discrepancyType: string;
  severity: string;
  status: string;
  description: string;
  detectedAt: string;
  resolvedAt: string | null;
  resolution: string | null;
  trackableUnit: { identifier: string; unitType: string; order?: { orderNumber: string } };
  expectedStop?: { location: { name: string } };
  actualStop?: { location: { name: string } };
}

const discrepancyTypeLabels: Record<string, string> = {
  misdrop_early: 'Déposé trop tôt',
  misdrop_late: 'Déposé trop tard',
  missing_at_stop: 'Manquant à l’arrêt',
  unexpected_at_stop: 'Inattendu à l’arrêt',
  left_on_vehicle: 'Laissé dans le véhicule',
  damaged: 'Endommagé',
  wrong_destination: 'Mauvaise destination',
};

const CARGO_CONDITION_LABELS: Record<string, string> = {
  good: 'Bon état',
  damaged: 'Endommagé',
  lost: 'Perdu',
  unknown: 'Inconnu',
};

const CARGO_SEVERITY_LABELS: Record<string, string> = {
  low: 'Faible',
  medium: 'Moyenne',
  high: 'Élevée',
  critical: 'Critique',
};

const CARGO_UNIT_TYPE_LABELS: Record<string, string> = {
  pallet: 'Palette',
  box: 'Carton',
  tote: 'Bac',
  crate: 'Caisse',
};

const CARGO_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  arrived: 'Arrivé',
  in_progress: 'En cours',
  completed: 'Terminé',
  delivered: 'Livré',
  investigating: 'En investigation',
  open: 'Ouvert',
  resolved: 'Résolu',
  dismissed: 'Rejeté',
};

function severityVariant(severity: string): 'destructive' | 'warning' | 'info' {
  if (severity === 'critical' || severity === 'high') return 'destructive';
  if (severity === 'medium') return 'warning';
  return 'info';
}

function conditionVariant(condition: string): 'success' | 'destructive' | 'warning' | 'muted' {
  if (condition === 'good') return 'success';
  if (condition === 'damaged' || condition === 'lost') return 'destructive';
  if (condition === 'unknown') return 'warning';
  return 'muted';
}

function unitTypeIcon(unitType: string): typeof Package {
  if (unitType === 'pallet') return Box;
  if (unitType === 'box') return Package;
  if (unitType === 'tote') return ShoppingBasket;
  return Package;
}

function CargoTab({ shipmentId }: { shipmentId: string }) {
  const [manifest, setManifest] = useState<CargoManifest | null>(null);
  const [discrepancies, setDiscrepancies] = useState<CargoDiscrepancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resolving, setResolving] = useState<string | null>(null);

  const loadData = useCallback(() => {
    if (!shipmentId) return;
    setLoading(true);
    Promise.all([
      fetch(`${API_URL}/api/v1/shipments/${shipmentId}/cargo-manifest`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/shipments/${shipmentId}/cargo-discrepancies`).then(r => r.json()),
    ])
      .then(([manifestRes, discRes]) => {
        if (manifestRes.error) throw new Error(manifestRes.error);
        setManifest(manifestRes.data);
        setDiscrepancies(discRes.data || []);
        setError('');
      })
      .catch(err => setError(err.message || 'Échec du chargement des données de marchandise'))
      .finally(() => setLoading(false));
  }, [shipmentId]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleResolve = async (discId: string) => {
    const resolution = prompt('Notes de résolution :');
    if (!resolution) return;
    setResolving(discId);
    try {
      const res = await fetch(`${API_URL}/api/v1/cargo-discrepancies/${discId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'resolved', resolution }),
      });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      loadData();
    } catch (err: any) {
      alert(`Échec de la résolution : ${err.message}`);
    } finally {
      setResolving(null);
    }
  };

  const handleInvestigate = async (discId: string) => {
    try {
      await fetch(`${API_URL}/api/v1/cargo-discrepancies/${discId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'investigating' }),
      });
      loadData();
    } catch { /* ignore */ }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <h3 className="text-base font-medium">Chargement des marchandises…</h3>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <XCircle className="h-5 w-5" />
        {error}
      </div>
    );
  }

  if (!manifest || (manifest.totalExpected === 0 && manifest.unassignedUnits.length === 0)) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
          <Package className="h-12 w-12 opacity-30" />
          <h3 className="text-base font-medium">Aucune unité de marchandise suivie</h3>
          <p className="max-w-md text-center text-sm">
            Ajoutez des unités suivies (palettes, bacs, cartons) aux commandes de ce voyage pour activer le suivi des marchandises.
          </p>
        </CardContent>
      </Card>
    );
  }

  const openDiscrepancies = discrepancies.filter(d => d.status === 'open' || d.status === 'investigating');

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Package className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{manifest.totalExpected}</div>
          <div className="mt-1 text-sm text-muted-foreground">Unités attendues</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/15 text-success">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{manifest.totalScanned}</div>
          <div className="mt-1 text-sm text-muted-foreground">Scannées / confirmées</div>
        </Card>
        <Card className="p-5">
          <div
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-lg',
              openDiscrepancies.length > 0 ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground',
            )}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{openDiscrepancies.length}</div>
          <div className="mt-1 text-sm text-muted-foreground">Incidents ouverts</div>
        </Card>
        <Card className="p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{manifest.stops.length}</div>
          <div className="mt-1 text-sm text-muted-foreground">Arrêts de livraison</div>
        </Card>
      </div>

      {openDiscrepancies.length > 0 && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Incidents marchandise ({openDiscrepancies.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {openDiscrepancies.map((disc) => (
              <div
                key={disc.id}
                className="flex items-center gap-3 border-b border-border p-4 last:border-0"
              >
                <AlertTriangle
                  className={cn(
                    'h-5 w-5 shrink-0',
                    disc.severity === 'critical' || disc.severity === 'high' ? 'text-destructive' : 'text-warning',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">
                      {discrepancyTypeLabels[disc.discrepancyType] || disc.discrepancyType}
                    </span>
                    <Badge variant={severityVariant(disc.severity)}>
                      {CARGO_SEVERITY_LABELS[disc.severity] || disc.severity}
                    </Badge>
                    {disc.status === 'investigating' && <Badge variant="warning">En investigation</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{disc.description}</div>
                  <div className="text-xs text-muted-foreground">
                    Détecté le {new Date(disc.detectedAt).toLocaleString('fr-FR')}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {disc.status === 'open' && (
                    <Button variant="outline" size="sm" onClick={() => handleInvestigate(disc.id)}>
                      Investiguer
                    </Button>
                  )}
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleResolve(disc.id)}
                    disabled={resolving === disc.id}
                  >
                    {resolving === disc.id ? 'Résolution…' : 'Résoudre'}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {manifest.stops.map((stop) => {
        const hasIssues = stop.discrepancies.filter(d => d.status !== 'resolved' && d.status !== 'dismissed').length > 0;
        const allDelivered = stop.status === 'completed' && stop.expectedUnits.length > 0;

        return (
          <Card key={stop.stopId} className={cn(hasIssues && 'border-destructive')}>
            <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-base">
                  Arrêt {stop.sequenceNumber} — {stop.locationName}
                </CardTitle>
                <div className="mt-1 text-xs text-muted-foreground">
                  {stopTypeLabelFr(stop)} · {CARGO_STATUS_LABELS[stop.status] || stop.status}
                  {stop.expectedUnits.length > 0 && ` · ${stop.expectedUnits.length} unité${stop.expectedUnits.length !== 1 ? 's' : ''} attendue${stop.expectedUnits.length !== 1 ? 's' : ''}`}
                </div>
              </div>
              {allDelivered && !hasIssues && (
                <Badge variant="success">
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  Tout livré
                </Badge>
              )}
              {hasIssues && (
                <Badge variant="destructive">
                  <AlertTriangle className="mr-1 h-3 w-3" />
                  Incidents détectés
                </Badge>
              )}
            </CardHeader>

            {stop.expectedUnits.length > 0 ? (
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Unité</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Commande</TableHead>
                      <TableHead>Articles</TableHead>
                      <TableHead>État</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stop.expectedUnits.map((unit) => {
                      const isAtThisStop = unit.currentStopId === stop.stopId;
                      const isScanned = stop.scannedUnits.some(s => s.id === unit.id);
                      const unitDisc = stop.discrepancies.find(
                        (d: any) => d.trackableUnitId === unit.id && d.status !== 'resolved' && d.status !== 'dismissed',
                      );
                      let statusLabel = 'En attente';
                      let statusVariantC: 'success' | 'destructive' | 'warning' | 'info' | 'muted' = 'muted';
                      if (isAtThisStop || isScanned) {
                        statusLabel = 'Livré';
                        statusVariantC = 'success';
                      } else if (stop.status === 'completed') {
                        statusLabel = isScanned ? 'Livré' : 'Non confirmé';
                        statusVariantC = isScanned ? 'success' : 'warning';
                      } else if (stop.status === 'arrived' || stop.status === 'in_progress') {
                        statusLabel = 'En transit';
                        statusVariantC = 'info';
                      }
                      if (unitDisc) {
                        statusLabel = discrepancyTypeLabels[(unitDisc as any).discrepancyType] || 'Incident';
                        statusVariantC = 'destructive';
                      }

                      const UnitIcon = unitTypeIcon(unit.unitType);

                      return (
                        <TableRow key={unit.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <UnitIcon className="h-4 w-4 text-muted-foreground" />
                              <div>
                                <div className="text-sm font-medium">{unit.identifier}</div>
                                {unit.barcode && (
                                  <div className="text-xs text-muted-foreground">{unit.barcode}</div>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm capitalize">
                            {CARGO_UNIT_TYPE_LABELS[unit.unitType] || unit.unitType}
                          </TableCell>
                          <TableCell>
                            <Link to={`/orders/${unit.orderId}`} className="text-sm text-primary hover:underline">
                              {unit.orderNumber}
                            </Link>
                          </TableCell>
                          <TableCell className="text-sm">{unit.lineItemCount}</TableCell>
                          <TableCell>
                            <Badge variant={conditionVariant(unit.condition)}>
                              {CARGO_CONDITION_LABELS[unit.condition] || unit.condition}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusVariantC}>{statusLabel}</Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            ) : (
              <CardContent className="py-6 text-center text-sm text-muted-foreground">
                Aucune unité de marchandise affectée à cet arrêt
              </CardContent>
            )}
          </Card>
        );
      })}

      {manifest.unassignedUnits.length > 0 && (
        <Card className="border-warning">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleHelp className="h-5 w-5 text-warning" />
              Marchandises non affectées ({manifest.unassignedUnits.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Ces unités suivies font partie du voyage mais ne sont affectées à aucun arrêt de livraison.
          </CardContent>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unité</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Commande</TableHead>
                  <TableHead>Articles</TableHead>
                  <TableHead>État</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {manifest.unassignedUnits.map((unit) => (
                  <TableRow key={unit.id}>
                    <TableCell className="font-medium">{unit.identifier}</TableCell>
                    <TableCell className="text-sm">
                      {CARGO_UNIT_TYPE_LABELS[unit.unitType] || unit.unitType}
                    </TableCell>
                    <TableCell>
                      <Link to={`/orders/${unit.orderId}`} className="text-sm text-primary hover:underline">
                        {unit.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">{unit.lineItemCount}</TableCell>
                    <TableCell>
                      <Badge variant={conditionVariant(unit.condition)}>
                        {CARGO_CONDITION_LABELS[unit.condition] || unit.condition}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {discrepancies.filter(d => d.status === 'resolved' || d.status === 'dismissed').length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Incidents résolus</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Incident</TableHead>
                  <TableHead>Unité</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Résolution</TableHead>
                  <TableHead>Résolu le</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {discrepancies
                  .filter(d => d.status === 'resolved' || d.status === 'dismissed')
                  .map((disc) => (
                    <TableRow key={disc.id}>
                      <TableCell>{discrepancyTypeLabels[disc.discrepancyType] || disc.discrepancyType}</TableCell>
                      <TableCell>{disc.trackableUnit?.identifier || '-'}</TableCell>
                      <TableCell><Badge variant="success">{CARGO_STATUS_LABELS[disc.status] || disc.status}</Badge></TableCell>
                      <TableCell className="text-sm text-muted-foreground">{disc.resolution || '-'}</TableCell>
                      <TableCell className="text-sm">{disc.resolvedAt ? new Date(disc.resolvedAt).toLocaleString('fr-FR') : '-'}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── SLA Tab ───────────────────────────────────────────────────────────
function SlaTab({ shipmentId }: { shipmentId: string }) {
  const [evals, setEvals] = useState<any[]>([]);
  const [slaLoading, setSlaLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setSlaLoading(true);
        const res = await fetch(`${API_URL}/api/v1/shipments/${shipmentId}/sla`);
        if (!res.ok) throw new Error(`Échec (${res.status})`);
        const json = await res.json();
        if (!cancelled) setEvals(json.data || []);
      } catch (err) {
        console.error('SLA fetch error:', err);
      } finally {
        if (!cancelled) setSlaLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [shipmentId]);

  if (slaLoading) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (evals.length === 0) {
    return (
      <div className="py-8 text-center text-muted-foreground">
        <Timer className="mx-auto h-12 w-12 opacity-40" />
        <h3 className="mt-2 text-base font-medium">Aucune évaluation SLA</h3>
        <p className="mx-auto mt-1 max-w-md text-sm">
          Aucune politique SLA ne suit ce voyage. Configurez les politiques dans Administration &gt; Paramètres &gt; Politiques SLA.
        </p>
      </div>
    );
  }

  const slaVariant = (status: string): 'info' | 'warning' | 'destructive' | 'success' | 'muted' => {
    const map: Record<string, 'info' | 'warning' | 'destructive' | 'success' | 'muted'> = {
      active: 'info',
      warning: 'warning',
      breached: 'destructive',
      met: 'success',
      cancelled: 'muted',
    };
    return map[status] || 'muted';
  };

  const SLA_STATUS_LABELS: Record<string, string> = {
    active: 'Actif',
    warning: 'Avertissement',
    breached: 'Dépassé',
    met: 'Respecté',
    cancelled: 'Annulé',
  };

  const formatRemaining = (e: any) => {
    if (e.status === 'met') return 'Respecté';
    if (e.status === 'breached') return e.breachDurationMinutes ? `${e.breachDurationMinutes} min de retard` : 'Dépassé';
    if (!e.slaDueAt) return '--';
    const mins = Math.round((new Date(e.slaDueAt).getTime() - Date.now()) / 60_000);
    if (mins < 0) return `${Math.abs(mins)} min de retard`;
    if (mins < 60) return `${mins} min`;
    if (mins < 1440) return `${Math.floor(mins / 60)} h ${mins % 60} min`;
    return `${Math.floor(mins / 1440)} j`;
  };

  return (
    <Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Règle</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Statut</TableHead>
            <TableHead>Temps restant</TableHead>
            <TableHead>Début</TableHead>
            <TableHead>Échéance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {evals.map((e: any) => (
            <TableRow key={e.id}>
              <TableCell className="font-medium">{e.ruleName}</TableCell>
              <TableCell className="text-xs text-muted-foreground">{(e.ruleType || '').replace(/_/g, ' ')}</TableCell>
              <TableCell>
                <Badge variant={slaVariant(e.status)}>{SLA_STATUS_LABELS[e.status] || e.status}</Badge>
              </TableCell>
              <TableCell
                className={cn(
                  'font-semibold',
                  e.status === 'breached' ? 'text-destructive' : e.status === 'warning' ? 'text-warning' : '',
                )}
              >
                {formatRemaining(e)}
              </TableCell>
              <TableCell className="text-xs">{e.slaStartedAt ? new Date(e.slaStartedAt).toLocaleString('fr-FR') : '--'}</TableCell>
              <TableCell className="text-xs">{e.slaDueAt ? new Date(e.slaDueAt).toLocaleString('fr-FR') : '--'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

// ─── Notes Tab ────────────────────────────────────────────────────────
// Notes are grouped by the same tag taxonomy used when composing them at
// shipment creation (see NOTE_TAGS in VNextCreateShipment.tsx) — a plain note,
// an "issue" note, or an "additional requirement" note. This is distinct from
// the platform-generated Issue Engine exceptions shown on the Activity tab.
const NOTE_GROUPS: {
  key: string;
  label: string;
  Icon: typeof MessageSquare;
  empty: string;
  border: string;
  iconBg: string;
  iconText: string;
}[] = [
  {
    key: 'issue', label: 'Incidents', Icon: AlertTriangle, empty: 'Aucun incident signalé pour ce voyage.',
    border: 'border-l-4 border-l-destructive', iconBg: 'bg-destructive/10', iconText: 'text-destructive',
  },
  {
    key: 'requirement', label: 'Exigences supplémentaires', Icon: Info, empty: 'Aucune exigence supplémentaire signalée.',
    border: 'border-l-4 border-l-info', iconBg: 'bg-info/10', iconText: 'text-info',
  },
  {
    key: '', label: 'Notes standard', Icon: MessageSquare, empty: 'Aucune note standard pour le moment.',
    border: 'border-l-4 border-l-primary', iconBg: 'bg-primary/10', iconText: 'text-primary',
  },
];

// A lane shipment is measured against the lane's route. When its stops no longer match the lane's
// (an order added a drop the lane doesn't visit), say so while it can still be changed, and offer
// the two fixes (#328): move it to a custom route, which gets a route through its own stops, or save
// its stops as a new lane.
function LaneStopsMismatch({ shipment, onChanged }: { shipment: any; onChanged: () => void }) {
  const [lane, setLane] = useState<any | null>(null);
  const [busy, setBusy] = useState<'custom' | 'lane' | null>(null);
  const editable = shipment.status === 'draft' || shipment.status === 'ready';

  useEffect(() => {
    if (!shipment.laneId || !editable) { setLane(null); return; }
    fetch(`${API_URL}/api/v1/lanes/${shipment.laneId}`)
      .then(r => r.json())
      .then(json => setLane(json.data ?? null))
      .catch(() => setLane(null));
  }, [shipment.laneId, editable]);

  const stopIds: string[] = [...(shipment.stops || [])]
    .sort((a: any, b: any) => a.sequenceNumber - b.sequenceNumber)
    .map((st: any) => st.locationId);
  const laneIds: string[] = lane ? [lane.originId, ...(lane.stops || []).map((st: any) => st.locationId), lane.destinationId] : [];
  if (!lane || stopIds.length < 2 || stopIds.join(',') === laneIds.join(',')) return null;

  const offLane = (shipment.stops || []).filter((st: any) => !laneIds.includes(st.locationId));
  const route = { originId: stopIds[0], destinationId: stopIds[stopIds.length - 1], waypoints: stopIds.slice(1, -1) };

  const save = async (kind: 'custom' | 'lane') => {
    setBusy(kind);
    try {
      let laneId: string | null = null;
      if (kind === 'lane') {
        const res = await fetch(`${API_URL}/api/v1/lanes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originId: route.originId,
            destinationId: route.destinationId,
            serviceLevel: lane.serviceLevel,
            supportsTemperatureControl: lane.supportsTemperatureControl,
            supportsHazmat: lane.supportsHazmat,
            stops: route.waypoints.map((locationId, i) => ({ locationId, order: i + 1 })),
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.error) throw new Error(json.error || 'Impossible de créer la ligne');
        laneId = json.data?.id;
      }
      const res = await fetch(`${API_URL}/api/v1/shipments/${shipment.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ laneId, ...route }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Impossible de mettre à jour le voyage');
      toast.success(kind === 'lane' ? 'Arrêts enregistrés comme nouvelle ligne' : 'Passé en itinéraire personnalisé');
      onChanged();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-start gap-3 rounded-md border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <div className="space-y-2">
        <div>
          <strong>Les arrêts ne correspondent pas à la ligne</strong>
          <p className="mt-1">
            Ce voyage suit la ligne {lane.name}, mais {offLane.length > 0
              ? `${offLane.map((st: any) => st.location?.name || 'un arrêt').join(', ')} ${offLane.length === 1 ? 'n’en fait pas partie' : 'n’en font pas partie'}`
              : 'ses arrêts ne sont pas dans le même ordre'}. Les points de contrôle et la carte suivent l’itinéraire de la ligne.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => save('custom')}>
            {busy === 'custom' && <Loader2 className="h-4 w-4 animate-spin" />}
            Passer en itinéraire personnalisé
          </Button>
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => save('lane')}>
            {busy === 'lane' && <Loader2 className="h-4 w-4 animate-spin" />}
            Enregistrer comme nouvelle ligne
          </Button>
        </div>
      </div>
    </div>
  );
}

function NotesTab({ shipmentId }: { shipmentId: string }) {
  const { user, hasRole } = useCurrentUser();
  const isAdmin = hasRole('admin');
  const currentUserId = user?.id ?? null;

  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [noteTag, setNoteTag] = useState(NOTE_TAGS[0].key);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);

  const loadAttachments = useCallback(() => {
    fetch(`${API_URL}/api/v1/attachments?entityType=shipment&entityId=${shipmentId}`)
      .then(r => r.json())
      .then(json => setAttachments(json.data || []))
      .catch(() => { });
  }, [shipmentId]);

  useEffect(() => { loadAttachments(); }, [loadAttachments]);

  const uploadAttachment = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('entityType', 'shipment');
      form.append('entityId', shipmentId);
      const res = await fetch(`${API_URL}/api/v1/attachments`, { method: 'POST', body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec du chargement du fichier');
        return;
      }
      loadAttachments();
    } finally {
      setUploading(false);
    }
  };

  const downloadAttachment = async (a: any) => {
    const res = await fetch(`${API_URL}/api/v1/attachments/${a.id}/download`);
    if (!res.ok) { toast.error('Téléchargement impossible'); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = a.fileName || 'fichier';
    link.click();
    URL.revokeObjectURL(url);
  };

  const deleteAttachment = async (id: string) => {
    if (!window.confirm('Supprimer ce fichier ?')) return;
    await fetch(`${API_URL}/api/v1/attachments/${id}`, { method: 'DELETE' });
    loadAttachments();
  };

  const loadComments = useCallback(() => {
    fetch(`${API_URL}/api/v1/comments?entityType=shipment&entityId=${shipmentId}`)
      .then(r => r.json())
      .then(json => setComments(json.data?.items || json.data || []))
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [shipmentId]);

  useEffect(() => { loadComments(); }, [loadComments]);

  const handleSubmit = async () => {
    if (!newComment.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType: 'shipment', entityId: shipmentId, body: newComment, tag: noteTag || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de la publication du commentaire');
        return;
      }
      setNewComment('');
      setNoteTag(NOTE_TAGS[0].key);
      loadComments();
    } catch {
      toast.error('Échec de la publication du commentaire');
    } finally {
      setSubmitting(false);
    }
  };

  const beginEdit = (c: any) => {
    setEditingId(c.id);
    setEditingDraft(c.body || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingDraft('');
  };

  const saveEdit = async (id: string) => {
    if (!editingDraft.trim()) return;
    setBusyId(id);
    try {
      const res = await fetch(`${API_URL}/api/v1/comments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: editingDraft }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de la mise à jour du commentaire');
        return;
      }
      cancelEdit();
      loadComments();
    } catch {
      toast.error('Échec de la mise à jour du commentaire');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Supprimer ce commentaire ? Il sera masqué mais conservé pour l’audit.')) return;
    setBusyId(id);
    try {
      const res = await fetch(`${API_URL}/api/v1/comments/${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de la suppression du commentaire');
        return;
      }
      loadComments();
    } catch {
      toast.error('Échec de la suppression du commentaire');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  const renderNote = (c: any) => {
    const isAuthor = !!currentUserId && c.authorId === currentUserId;
    const canEdit = isAuthor && c.authorType !== 'agent';
    const canDelete = (isAuthor || isAdmin) && c.authorType !== 'agent';
    const isEditing = editingId === c.id;
    const busy = busyId === c.id;
    return (
      <div key={c.id} className="group flex gap-3 border-b border-border py-3 last:border-0">
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white',
            c.authorType === 'agent' ? 'bg-info' : 'bg-primary',
          )}
        >
          {c.authorType === 'agent'
            ? <Bot className="h-4 w-4" />
            : (c.authorName || '?').split(/\s+/).map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)}
        </div>
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{c.authorName || 'Utilisateur inconnu'}</span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {c.createdAt ? new Date(c.createdAt).toLocaleString('fr-FR') : ''}
                {c.updatedAt && c.createdAt && c.updatedAt !== c.createdAt && (
                  <span className="ml-1 italic">(modifié)</span>
                )}
              </span>
              {!isEditing && (canEdit || canDelete) && (
                <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => beginEdit(c)}
                      disabled={busy}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      title="Modifier le commentaire"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      disabled={busy}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title={isAuthor ? 'Supprimer le commentaire' : 'Supprimer (admin)'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          {isEditing ? (
            <div className="flex gap-2">
              <textarea
                className="flex w-full flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={editingDraft}
                onChange={e => setEditingDraft(e.target.value)}
                rows={2}
                autoFocus
              />
              <div className="flex flex-col gap-1 self-end">
                <Button
                  size="sm"
                  variant="gradient"
                  onClick={() => saveEdit(c.id)}
                  disabled={busy || !editingDraft.trim() || editingDraft === c.body}
                >
                  {busy ? '...' : 'Enregistrer'}
                </Button>
                <Button size="sm" variant="ghost" onClick={cancelEdit} disabled={busy} title="Annuler">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.body}</p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {NOTE_GROUPS.map(group => {
        const items = comments.filter((c: any) => (group.key ? c.tag === group.key : c.tag !== 'issue' && c.tag !== 'requirement'));
        return (
          <div key={group.key || 'standard'}>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-md', group.iconBg, group.iconText)}>
                <group.Icon className="h-3.5 w-3.5" />
              </span>
              <span className="uppercase tracking-wide text-muted-foreground">
                {group.label} ({items.length})
              </span>
            </h3>
            <Card className={group.border}>
              <CardContent className="pt-6">
                {items.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
                    <group.Icon className={cn('h-10 w-10 opacity-40', group.iconText)} />
                    <p className="text-sm">{group.empty}</p>
                  </div>
                ) : (
                  items.map(renderNote)
                )}
              </CardContent>
            </Card>
          </div>
        );
      })}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ajouter une note</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Catégorie</Label>
            <div className="flex flex-wrap gap-2">
              {NOTE_TAGS.map(t => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setNoteTag(t.key)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm transition-colors',
                    noteTag === t.key ? t.activeClass : 'border-border hover:border-primary/40 bg-transparent',
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', t.dotClass)} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <textarea
              className="flex w-full flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              placeholder="Ajouter une note..."
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              rows={2}
            />
            <Button variant="gradient" onClick={handleSubmit} disabled={submitting || !newComment.trim()} className="self-end">
              {submitting ? '...' : 'Publier'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fichiers du trajet</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label>Charger un fichier (document, photo, preuve de livraison…)</Label>
            <Input
              type="file"
              disabled={uploading}
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) uploadAttachment(file);
                e.target.value = '';
              }}
            />
            {uploading && <p className="text-xs text-muted-foreground">Chargement…</p>}
          </div>
          {attachments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun fichier pour ce voyage.</p>
          ) : (
            <div className="space-y-2">
              {attachments.map((a: any) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{a.fileName}</div>
                    <div className="text-xs text-muted-foreground">
                      {Math.max(1, Math.round((a.fileSize || 0) / 1024))} Ko · {a.createdAt ? new Date(a.createdAt).toLocaleDateString('fr-FR') : ''}
                      {a.description ? ` · ${a.description}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => downloadAttachment(a)}>Télécharger</Button>
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteAttachment(a.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Carrier Tracking Tab ─────────────────────────────────────────────
const TRACKING_STATUS_VARIANT: Record<string, 'success' | 'destructive' | 'info' | 'warning' | 'default' | 'muted'> = {
  delivered: 'success',
  in_transit: 'info',
  out_for_delivery: 'default',
  exception: 'destructive',
  info_received: 'warning',
  return_to_sender: 'destructive',
  unknown: 'muted',
};

function CarrierTrackingTab({ shipmentId }: { shipmentId: string }) {
  const [events, setEvents] = useState<any[]>([]);
  const [tracking, setTracking] = useState<{ hasCarrier: boolean; hasIntegration: boolean; integrationStatus: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/shipments/${shipmentId}/carrier-tracking`)
      .then(r => r.json())
      .then(j => {
        setEvents(j.data?.events || []);
        setTracking(j.data?.tracking ?? null);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [shipmentId]);

  const handlePoll = async () => {
    setPolling(true);
    setMessage(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${shipmentId}/carrier-tracking/poll`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Échec de l’interrogation');
      setMessage(`Interrogation terminée : ${json.data?.eventsCreated ?? 0} nouvel événement${(json.data?.eventsCreated ?? 0) === 1 ? '' : 's'}`);
      const evRes = await fetch(`${API_URL}/api/v1/shipments/${shipmentId}/carrier-tracking`);
      const evJson = await evRes.json();
      setEvents(evJson.data?.events || []);
      setTracking(evJson.data?.tracking ?? null);
    } catch (err) {
      setMessage(`Erreur : ${(err as Error).message}`);
    } finally {
      setPolling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Événements de suivi transporteur</CardTitle>
        <Button variant="outline" size="sm" onClick={handlePoll} disabled={polling}>
          <RefreshCw className={cn('h-4 w-4', polling && 'animate-spin')} />
          {polling ? 'Interrogation…' : 'Interroger maintenant'}
        </Button>
      </CardHeader>
      <CardContent>
        {message && (
          <div
            className={cn(
              'mb-4 rounded-md p-3 text-sm',
              message.startsWith('Erreur')
                ? 'border border-destructive/30 bg-destructive/10 text-destructive'
                : 'border border-success/30 bg-success/10 text-success',
            )}
          >
            {message}
          </div>
        )}

        {tracking && !tracking.hasIntegration ? (
          <div className="py-8 text-center text-muted-foreground">
            <AlertTriangle className="mx-auto h-10 w-10 opacity-40" />
            <p className="mt-2 text-sm">
              {tracking.hasCarrier ? 'Ce transporteur n’a pas d’intégration de suivi configurée.' : 'Aucun transporteur affecté pour le moment.'}
            </p>
            <p className="text-xs">
              {tracking.hasCarrier
                ? 'Configurez une intégration de suivi pour ce transporteur afin d’afficher les mises à jour en direct ici.'
                : 'Affectez un transporteur à ce voyage pour activer le suivi.'}
            </p>
          </div>
        ) : tracking && tracking.integrationStatus !== 'active' ? (
          <div className="py-8 text-center text-muted-foreground">
            <AlertTriangle className="mx-auto h-10 w-10 opacity-40" />
            <p className="mt-2 text-sm">
              L’intégration de suivi est {(tracking.integrationStatus || 'inactive').replace(/_/g, ' ')}.
            </p>
            <p className="text-xs">Les événements apparaîtront ici une fois l’intégration active.</p>
          </div>
        ) : events.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            <SearchX className="mx-auto h-10 w-10 opacity-40" />
            <p className="mt-2 text-sm">Aucun événement de suivi transporteur pour le moment.</p>
            <p className="text-xs">Les événements apparaîtront ici dès que l’API de suivi du transporteur publiera des mises à jour.</p>
          </div>
        ) : (
          <ol className="relative space-y-6 border-l border-border pl-6">
            {events.map((ev: any, i: number) => {
              const statusLabel = TRACKING_STATUS_LABELS[ev.status] || (ev.status || 'unknown').replace(/_/g, ' ');
              const variant = TRACKING_STATUS_VARIANT[ev.status] || 'muted';
              const dotTone =
                ev.status === 'delivered' ? 'border-success/30 bg-success/10 text-success' :
                  ev.status === 'exception' ? 'border-destructive/30 bg-destructive/10 text-destructive' :
                    'border-info/30 bg-info/10 text-info';
              const location = [ev.city, ev.state, ev.country].filter(Boolean).join(', ');
              return (
                <li key={ev.id || i} className="relative">
                  <span
                    className={cn(
                      'absolute -left-[35px] flex h-6 w-6 items-center justify-center rounded-full border',
                      dotTone,
                    )}
                  >
                    <Truck className="h-3 w-3" />
                  </span>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">
                    {ev.occurredAt ? new Date(ev.occurredAt).toLocaleString('fr-FR') : ''}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium">
                    <Badge variant={variant}>{statusLabel}</Badge>
                    <span className="font-mono text-xs text-muted-foreground">{ev.trackingNumber}</span>
                    <Badge variant="muted" className="text-[10px]">{ev.source}</Badge>
                  </div>
                  {ev.statusDetail && (
                    <div className="mt-0.5 text-xs text-muted-foreground">{ev.statusDetail}</div>
                  )}
                  {location && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" />
                      {location}
                    </div>
                  )}
                  {ev.signedBy && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <Pen className="h-3 w-3" />
                      Signé par : {ev.signedBy}
                    </div>
                  )}
                  {ev.estimatedDelivery && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      ETA : {new Date(ev.estimatedDelivery).toLocaleString('fr-FR')}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Events Tab (read-only, platform-generated timeline) ───────────────
const EVENT_DESCRIPTION_FR: Record<string, string> = {
  'Shipment created': 'Voyage créé',
  'Shipment updated': 'Voyage mis à jour',
  'Carrier assigned': 'Transporteur affecté',
  'Shipment restored': 'Voyage restauré',
  'Shipment archived': 'Voyage archivé',
  'Shipment deleted': 'Voyage supprimé',
};

function eventTone(eventType: string): string {
  switch (eventType) {
    case 'delivered':
    case 'enters_destination':
      return 'border-success/30 bg-success/10 text-success';
    case 'journey_checkpoint':
      return 'border-info/30 bg-info/10 text-info';
    case 'exception':
      return 'border-destructive/30 bg-destructive/10 text-destructive';
    case 'arrives_origin':
    case 'leaves_origin':
    case 'entered_waypoint':
    case 'exited_waypoint':
      return 'border-warning/30 bg-warning/10 text-warning';
    case 'archived':
    case 'unarchived':
    case 'deleted':
      return 'border-muted bg-muted text-muted-foreground';
    default:
      return 'border-info/30 bg-info/10 text-info';
  }
}

function EventsTab({ shipmentId }: { shipmentId: string }) {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [eventType, setEventType] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const fetchEvents = useCallback(() => {
    const params = new URLSearchParams();
    if (eventType !== 'all') params.set('eventType', eventType);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', `${toDate}T23:59:59Z`);
    const qs = params.toString();
    return fetch(`${API_URL}/api/v1/shipments/${shipmentId}/events${qs ? `?${qs}` : ''}`)
      .then(r => r.json())
      .then(j => { if (!j.error) setEvents(j.data || []); })
      .catch(() => { });
  }, [shipmentId, eventType, fromDate, toDate]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchEvents().finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fetchEvents]);

  // Live refresh: opt-in, ≥30s, skipped while the tab is hidden — see
  // .claude/rules/realtime.md. This codebase has no WebSocket/SSE transport yet.
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (!document.hidden) fetchEvents();
    }, 30_000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchEvents]);

  const hasFilters = eventType !== 'all' || !!fromDate || !!toDate;
  const clearFilters = () => { setEventType('all'); setFromDate(''); setToDate(''); };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Chronologie des événements</CardTitle>
          <Button
            variant={autoRefresh ? 'default' : 'outline'}
            size="sm"
            onClick={() => setAutoRefresh(prev => !prev)}
            title={autoRefresh ? 'Arrêter le rafraîchissement (30 s)' : 'Rafraîchir automatiquement (30 s)'}
          >
            {autoRefresh ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoRefresh ? 'Direct' : 'Auto'}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={eventType} onValueChange={setEventType}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Tous les types d’événement" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les types d’événement</SelectItem>
              {SHIPMENT_EVENT_TYPES.map(t => (
                <SelectItem key={t.type} value={t.type}>{shipmentEventLabelFr(t.type)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DatePicker type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} aria-label="Date de début" className="w-[160px]" />
          <span className="text-xs text-muted-foreground">au</span>
          <DatePicker type="date" value={toDate} onChange={e => setToDate(e.target.value)} aria-label="Date de fin" className="w-[160px]" />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X className="h-4 w-4" />
              Effacer
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement des événements…
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-muted-foreground">
            <Clock className="h-8 w-8 opacity-50" />
            <p className="text-sm">{hasFilters ? 'Aucun événement ne correspond à ces filtres.' : 'Aucun événement enregistré pour le moment.'}</p>
          </div>
        ) : (
          <ol className="relative space-y-6 border-l border-border pl-6">
            {events.map((ev: any, i: number) => (
              <li key={ev.id || i} className="relative">
                <span className={cn('absolute -left-[35px] flex h-6 w-6 items-center justify-center rounded-full border', eventTone(ev.eventType))}>
                  <Clock className="h-3 w-3" />
                </span>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {ev.eventTime ? new Date(ev.eventTime).toLocaleString('fr-FR') : ''}
                </div>
                <div className="mt-1 text-sm font-medium">{shipmentEventLabelFr(ev.eventType)}</div>
                {ev.description && (
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {EVENT_DESCRIPTION_FR[ev.description] || ev.description}
                  </div>
                )}
                {(ev.address || ev.locationSummary) && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" />
                    {ev.address || ev.locationSummary}
                  </div>
                )}
                {ev.lat != null && ev.lng != null && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Crosshair className="h-3 w-3" />
                    {ev.lat.toFixed(4)}, {ev.lng.toFixed(4)}
                  </div>
                )}
                {ev.deviceName && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Radio className="h-3 w-3" />
                    {ev.deviceName}
                    {ev.deviceId ? ` (${ev.deviceId})` : ''}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main Component ───────────────────────────────────────────────────
export default function VNextShipmentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); }, [id]);
  const [activeTab, setActiveTab] = useState('details');
  const tabsListRef = useRef<HTMLDivElement>(null);
  const [shipment, setShipment] = useState<any>(null);
  const [shipmentType, setShipmentType] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [documents, setDocuments] = useState<any[]>([]);
  const [generating, setGenerating] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [bolReadiness, setBolReadiness] = useState<
    { ready: boolean; missing: string[]; orderCount: number; lineItemCount: number } | null
  >(null);
  const [routeDeviation, setRouteDeviation] = useState<any>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [unarchiving, setUnarchiving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [laneRoute, setLaneRoute] = useState<any>(undefined);
  const [showLane, setShowLane] = useState(true);
  const [showRoute, setShowRoute] = useState(true);
  const [stopDistanceDrafts, setStopDistanceDrafts] = useState<Record<string, string>>({});
  const [savingStopDistanceId, setSavingStopDistanceId] = useState<string | null>(null);
  const [addOrderOpen, setAddOrderOpen] = useState(false);
  const [eligibleOrders, setEligibleOrders] = useState<any[]>([]);
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const [eligibleSearch, setEligibleSearch] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [addingOrders, setAddingOrders] = useState(false);
  const { hasPermission } = useCurrentUser();
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  // Bumped after a link is issued so the Shared links tab reloads without a full refetch.
  const [shareLinksVersion, setShareLinksVersion] = useState(0);
  const [uploadDocOpen, setUploadDocOpen] = useState(false);

  useEffect(() => {
    if (loading) return;
    const list = tabsListRef.current;
    const activeTrigger = list?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
    if (!list || !activeTrigger) return;

    const targetLeft = activeTrigger.offsetLeft - (list.clientWidth - activeTrigger.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeTab, loading]);

  const loadShipment = useCallback((showSpinner = true) => {
    if (!id) return;
    if (showSpinner) setLoading(true);
    setNotFound(false);
    fetch(`${API_URL}/api/v1/shipments/${id}`)
      .then(res => {
        // A soft-deleted (or genuinely missing) shipment 404s — render the
        // styled not-found screen rather than a generic error.
        if (res.status === 404) { setNotFound(true); return null; }
        if (!res.ok) throw new Error('Échec du chargement du voyage');
        return res.json();
      })
      .then(json => {
        if (!json) return;
        if (json.error) throw new Error(json.error);
        setShipment(json.data);
        if (json.data?.shipmentTypeId) {
          fetch(`${API_URL}/api/v1/shipment-types/${json.data.shipmentTypeId}`)
            .then(r => r.json())
            .then(j => { if (!j.error) setShipmentType(j.data); })
            .catch(() => { });
        }
      })
      .catch(err => setError(err.message))
      .finally(() => { if (showSpinner) setLoading(false); });
  }, [id]);

  useEffect(() => { loadShipment(); }, [loadShipment]);

  const saveStopDistance = async (stopId: string) => {
    if (!id || savingStopDistanceId === stopId) return;
    const savedValue = shipment?.stops?.find((stop: any) => stop.id === stopId)?.distanceKmFromPrevious;
    const rawValue = stopDistanceDrafts[stopId] ?? (savedValue == null ? '' : String(savedValue));
    const distanceKm = rawValue.trim() === '' ? null : Number(rawValue);
    if (distanceKm != null && (!Number.isSafeInteger(distanceKm) || distanceKm < 0)) {
      toast.error('Saisissez un nombre entier de kilomètres supérieur ou égal à zéro.');
      return;
    }

    setSavingStopDistanceId(stopId);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stopDistances: [{ stopId, distanceKmFromPrevious: distanceKm }],
        }),
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || 'Échec de l’enregistrement des kilomètres');
      await loadShipment(false);
      toast.success('Kilométrage réel enregistré.');
    } catch (error) {
      toast.error((error as Error).message || 'Échec de l’enregistrement des kilomètres');
    } finally {
      setSavingStopDistanceId(null);
    }
  };

  const openAddOrderModal = useCallback(() => {
    if (!id) return;
    setAddOrderOpen(true);
    setSelectedOrderIds(new Set());
    setEligibleSearch('');
    setEligibleLoading(true);
    fetch(`${API_URL}/api/v1/shipments/${id}/eligible-orders`)
      .then(res => res.json())
      .then(json => setEligibleOrders(json.data || []))
      .catch(() => setEligibleOrders([]))
      .finally(() => setEligibleLoading(false));
  }, [id]);

  const toggleEligibleOrder = useCallback((orderId: string) => {
    setSelectedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId); else next.add(orderId);
      return next;
    });
  }, []);

  const handleAddOrders = useCallback(async () => {
    if (!id || selectedOrderIds.size === 0) return;
    setAddingOrders(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}/add-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds: Array.from(selectedOrderIds) }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de l’ajout des commandes', { duration: 8000 });
        return;
      }
      const errors: string[] = json.data?.errors || [];
      if (errors.length > 0) {
        toast.warning(json.data.message, { duration: 9000 });
      } else {
        toast.success(json.data.message);
      }
      setAddOrderOpen(false);
      loadShipment(false);
    } catch {
      toast.error('Échec de l’ajout des commandes');
    } finally {
      setAddingOrders(false);
    }
  }, [id, selectedOrderIds, loadShipment]);

  const [orderActionBusyId, setOrderActionBusyId] = useState<string | null>(null);

  const handleRemoveOrder = useCallback(async (orderId: string, orderNumber: string) => {
    if (!id) return;
    if (!window.confirm(`Retirer la commande ${orderNumber} de ce voyage ? Elle pourra être ajoutée à un autre voyage.`)) return;
    setOrderActionBusyId(orderId);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}/orders/${orderId}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec du retrait de la commande', { duration: 8000 });
        return;
      }
      toast.success(`${orderNumber} retirée du voyage`);
      loadShipment(false);
    } catch {
      toast.error('Échec du retrait de la commande');
    } finally {
      setOrderActionBusyId(null);
    }
  }, [id, loadShipment]);

  const handleArchiveOrder = useCallback(async (orderId: string, orderNumber: string) => {
    if (!window.confirm(`Archiver la commande ${orderNumber} ? Vous pourrez la restaurer depuis Paramètres > Archives.`)) return;
    setOrderActionBusyId(orderId);
    try {
      const res = await fetch(`${API_URL}/api/v1/orders/${orderId}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de l’archivage de la commande', { duration: 8000 });
        return;
      }
      toast.success(`${orderNumber} archivée`);
      loadShipment(false);
    } catch {
      toast.error('Échec de l’archivage de la commande');
    } finally {
      setOrderActionBusyId(null);
    }
  }, [loadShipment]);

  const handleTransition = useCallback(async (toStatus: string) => {
    if (!id) return;
    setTransitioning(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toStatus }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec du changement de statut', { duration: 8000 });
        return;
      }
      toast.success(`Statut : ${shipmentStatusLabel(toStatus)}`);
      loadShipment(false);
    } catch {
      toast.error('Échec du changement de statut');
    } finally {
      setTransitioning(false);
    }
  }, [id, loadShipment]);

  const handleArchive = useCallback(async () => {
    if (!id) return;
    setArchiving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de l’archivage du voyage', { duration: 8000 });
        return;
      }
      toast.success('Voyage archivé');
      navigate('/shipments');
    } catch {
      toast.error('Échec de l’archivage du voyage');
    } finally {
      setArchiving(false);
    }
  }, [id, navigate]);

  const handleUnarchive = useCallback(async () => {
    if (!id) return;
    setUnarchiving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}/unarchive`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec du désarchivage du voyage', { duration: 8000 });
        return;
      }
      toast.success('Voyage restauré');
      loadShipment(false);
    } catch {
      toast.error('Échec du désarchivage du voyage');
    } finally {
      setUnarchiving(false);
    }
  }, [id, loadShipment]);

  const handleSoftDelete = useCallback(async () => {
    if (!id) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${id}/soft-delete`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de la suppression du voyage', { duration: 8000 });
        return;
      }
      toast.success('Voyage supprimé');
      navigate('/shipments');
    } catch {
      toast.error('Échec de la suppression du voyage');
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }, [id, navigate]);

  const loadDocuments = useCallback(() => {
    if (!id) return;
    fetch(`${API_URL}/api/v1/documents?shipmentId=${id}`)
      .then(r => r.json())
      .then(json => { if (!json.error) setDocuments(json.data || []); })
      .catch(() => { });
  }, [id]);

  useEffect(() => { loadDocuments(); }, [loadDocuments]);

  // BOL readiness drives the greyed-out state of the Generate BOL button. A BOL
  // is a legal document; if the shipment lacks the required cargo detail
  // (attached orders + per-line goods description/quantity/weight) we disable
  // the button rather than let the user generate an incomplete document.
  const loadBolReadiness = useCallback(() => {
    if (!id) return;
    fetch(`${API_URL}/api/v1/documents/bol-readiness/${id}`)
      .then(r => r.json())
      .then(json => { if (!json.error) setBolReadiness(json.data); })
      .catch(() => { });
  }, [id]);

  useEffect(() => { loadBolReadiness(); }, [loadBolReadiness]);

  // Check route deviation for in-transit shipments with a lane
  useEffect(() => {
    if (!shipment?.laneId) return;
    const inTransit = shipment.status === 'in_progress';
    if (!inTransit) return;

    const lat = shipment.currentLat;
    const lng = shipment.currentLng;
    if (!lat || !lng) return;

    fetch(`${API_URL}/api/v1/lanes/${shipment.laneId}/route/check-deviation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat, lng }),
    })
      .then(r => r.json())
      .then(json => {
        if (json.data?.isDeviated) {
          setRouteDeviation(json.data);
        }
      })
      .catch(() => { });
  }, [shipment?.laneId, shipment?.status, shipment?.currentLat, shipment?.currentLng]);

  // Fetch the shipment's planned route (if any) so it can be overlaid on the map: its own for a
  // custom route, otherwise its lane's (#328).
  // laneRoute stays `undefined` while this is unresolved, then settles to
  // either the route object or `null` (no route) — that
  // three-way state lets the default-visibility effect below tell "still
  // loading" apart from "confirmed no route".
  useEffect(() => {
    // Wait for the shipment itself to load first, so laneRoute doesn't settle to `null` ("no
    // route") before there's a shipment to ask about, locking in the wrong default below.
    if (!shipment?.id) return;
    fetch(`${API_URL}/api/v1/shipments/${shipment.id}/route`)
      .then(r => r.json())
      .then(json => setLaneRoute(json.error ? null : (json.data ?? null)))
      .catch(() => setLaneRoute(null));
  }, [shipment?.id, shipment?.laneId]);

  // Default the map to whichever layer is more useful: once we know whether
  // a planned route exists, show the route (and hide the plain straight
  // line) if one was found, otherwise fall back to the straight line. Only
  // applied once so it doesn't fight with the user's own toggle clicks.
  const routeDefaultsAppliedRef = useRef(false);
  useEffect(() => {
    if (routeDefaultsAppliedRef.current || laneRoute === undefined) return;
    routeDefaultsAppliedRef.current = true;
    const hasRoute = Array.isArray(laneRoute?.waypoints) && laneRoute.waypoints.length >= 2;
    setShowRoute(hasRoute);
    setShowLane(!hasRoute);
  }, [laneRoute]);

  const handleGenerateDoc = async (type: 'bol' | 'customs' | 'rate_confirmation') => {
    if (!id) return;
    const names: Record<string, string> = { bol: 'Connaissement (B/L)', customs: 'Formulaire douanier', rate_confirmation: 'Confirmation de tarif' };
    setGenerating(type);
    try {
      const endpoint = type === 'rate_confirmation'
        ? `${API_URL}/api/v1/documents/rate-confirmation`
        : `${API_URL}/api/v1/documents/generate/${type}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shipmentId: id }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || `Échec de la génération : ${names[type] || type}`, {
          duration: 8000,
        });
        return;
      }
      toast.success(`${names[type] || type} généré`);
      loadDocuments();
      if (type === 'bol') {
        navigate(`/documents/${json.data.id}/view`);
      }
    } catch {
      toast.error(`Échec de la génération : ${names[type] || type}`);
    } finally {
      setGenerating(null);
    }
  };

  // A plain `<a href>` triggers a browser navigation, which bypasses the
  // `window.fetch` interceptor in `authFetch.ts` — no Bearer token is sent
  // and the backend rejects with 401 (see VNextBolView's handleDownload,
  // which hit and fixed the same issue). Going through `fetch` lets the
  // interceptor attach the Authorization header; we read the response as a
  // blob and synthesise a click on a hidden anchor to actually save the file.
  const handleDownloadDoc = async (docId: string, fallbackFileName: string) => {
    setDownloadingDocId(docId);
    try {
      const res = await fetch(`${API_URL}/api/v1/documents/${docId}/download`);
      if (!res.ok) {
        let message = `Échec du téléchargement (${res.status})`;
        try {
          const json = await res.json();
          if (json?.error) message = json.error;
        } catch {
          // Body wasn't JSON — keep the status-based message.
        }
        toast.error(message);
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename="?([^";]+)"?/i);
      const fileName = match?.[1] || fallbackFileName;
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      toast.error((err as Error).message || 'Échec du téléchargement');
    } finally {
      setDownloadingDocId(null);
    }
  };

  const hasOriginCoords = !!(shipment?.origin?.lat && shipment?.origin?.lng);
  const hasDestCoords = !!(shipment?.destination?.lat && shipment?.destination?.lng);
  const hasCurrentCoords = !!(shipment?.currentLat && shipment?.currentLng);
  const hasAnyCoords = hasOriginCoords || hasDestCoords;

  // The map is declared, not driven. Markers and lines are derived from the shipment, and the
  // layer toggles simply leave a line out of the array rather than adding and removing it from a
  // live map. The adapter decides whether that is drawn by Leaflet or by Google.
  const pin = (colour: string, size: number, inner: boolean) =>
    `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${colour};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">`
    + (inner ? '<div style="width:6px;height:6px;border-radius:50%;background:white;"></div>' : '')
    + '</div>';

  const mapMarkers = useMemo<MapMarker[]>(() => {
    if (!shipment) return [];
    const out: MapMarker[] = [];

    if (hasOriginCoords) {
      out.push({
        id: 'origin',
        position: { lat: shipment.origin.lat, lng: shipment.origin.lng },
        html: pin(COLOR_INFO, 20, true),
        size: { width: 20, height: 20 },
        popupHtml: `<strong>Origine</strong><br/>${shipment.origin.city || ''}${shipment.origin.state ? `, ${shipment.origin.state}` : ''}`,
      });
    }
    if (hasDestCoords) {
      out.push({
        id: 'destination',
        position: { lat: shipment.destination.lat, lng: shipment.destination.lng },
        html: pin(COLOR_SUCCESS, 20, true),
        size: { width: 20, height: 20 },
        popupHtml: `<strong>Destination</strong><br/>${shipment.destination.city || ''}${shipment.destination.state ? `, ${shipment.destination.state}` : ''}`,
      });
    }
    // The pickup and final drop sit on the origin/destination pins already.
    (shipment.stops || [])
      .filter((st: any) => st.location?.lat && st.location?.lng)
      .filter((st: any) => st.locationId !== shipment.originId && st.locationId !== shipment.destinationId)
      .forEach((st: any, i: number) => {
      out.push({
        id: `stop-${st.id ?? i}`,
        position: { lat: st.location.lat, lng: st.location.lng },
        html: pin(COLOR_WARNING, 16, false),
        size: { width: 16, height: 16 },
        popupHtml: `<strong>Arrêt</strong><br/>${st.location.city || ''}${st.location.state ? `, ${st.location.state}` : ''}`,
      });
    });

    return out;
  }, [shipment, hasOriginCoords, hasDestCoords]);

  // Live tracked position — kept separate from mapMarkers because the "lane"
  // polyline below draws a straight line through mapMarkers in array order;
  // folding the current-position pin into that array would bend the lane
  // line through it.
  const currentPositionMarkers = useMemo<MapMarker[]>(() => {
    if (!shipment || !hasCurrentCoords) return [];
    return [{
      id: 'current-position',
      position: { lat: shipment.currentLat, lng: shipment.currentLng },
      html: pin(COLOR_PRIMARY, 22, true),
      size: { width: 22, height: 22 },
      popupHtml: `<strong>Position actuelle</strong>${shipment.lastLocationAt ? `<br/>${new Date(shipment.lastLocationAt).toLocaleString('fr-FR')}` : ''}`,
    }];
  }, [shipment, hasCurrentCoords]);

  const allMapMarkers = useMemo(
    () => [...mapMarkers, ...currentPositionMarkers],
    [mapMarkers, currentPositionMarkers]
  );

  const mapPolylines = useMemo<MapPolyline[]>(() => {
    const lines: MapPolyline[] = [];
    const lanePoints = laneLinePoints(shipment, hasOriginCoords, hasDestCoords);

    if (showLane && lanePoints.length >= 2) {
      lines.push({ id: 'lane-shadow', points: lanePoints, color: COLOR_MUTED, weight: 3, opacity: 0.7, dashed: true });
      lines.push({ id: 'lane', points: lanePoints, color: COLOR_INFO, weight: 4 });
    }

    const waypoints = laneRoute?.waypoints;
    if (showRoute && Array.isArray(waypoints) && waypoints.length >= 2) {
      lines.push({
        id: 'planned-route',
        points: waypoints.map((w: any) => ({ lat: w.lat, lng: w.lng })),
        color: COLOR_ROUTE,
        weight: 4,
        opacity: 0.9,
      });
    }

    return lines;
  }, [showLane, showRoute, laneRoute, shipment, hasOriginCoords, hasDestCoords]);

  // Framing follows whatever is actually drawn, so toggling the planned route on, or a fresh
  // location ping coming in, re-frames to include it rather than leaving part of it off screen.
  const mapFitTo = useMemo(
    () => [...allMapMarkers.map((m) => m.position), ...mapPolylines.flatMap((l) => l.points)],
    [allMapMarkers, mapPolylines]
  );


  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }
  if (notFound || (!error && !shipment)) {
    return (
      <div className="flex flex-col items-center justify-center gap-5 px-6 py-24 text-center">
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-muted text-6xl" role="img" aria-label="Loupe">
          🔍
        </div>
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">Voyage introuvable</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Impossible de trouver ce voyage. Il a peut-être été supprimé ou le lien est incorrect.
          </p>
        </div>
        <Button onClick={() => navigate('/shipments')}>
          <ArrowLeft className="h-4 w-4" />
          Retour aux voyages
        </Button>
      </div>
    );
  }
  if (error) {
    return (
      <div className="m-6 flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <XCircle className="h-5 w-5" />
        {error}
      </div>
    );
  }
  if (!shipment) {
    return (
      <div className="m-6 flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <XCircle className="h-5 w-5" />
        Voyage introuvable
      </div>
    );
  }

  const origin = shipment.origin || {};
  const destination = shipment.destination || {};
  const orders = shipment.orderShipments || [];
  const loads = shipment.loads || [];
  const primaryLoad = loads[0];
  const vehicleIllustration = getVehicleIllustration(
    primaryLoad?.vehicle?.type,
    primaryLoad?.trailer?.type,
    Boolean(primaryLoad?.vehicle),
  );
  const shipmentCurrency = shipment.currency || shipment.customer?.currency || null;
  const sortedStops = [...(shipment.stops || [])].sort(
    (a: any, b: any) => a.sequenceNumber - b.sequenceNumber,
  );
  const waypoints = sortedStops.length > 2 ? sortedStops.slice(1, -1) : [];
  const trackingWaypoints = sortedStops.filter(
    (stop: any) => stop.locationId !== shipment.originId && stop.locationId !== shipment.destinationId,
  );
  const destinationStop = sortedStops.find((stop: any) => stop.locationId === shipment.destinationId);
  const routeTimeline = [
    {
      id: 'origin',
      kind: 'Origine',
      title: origin.name || origin.city || 'Départ',
      subtitle: [origin.city, origin.state].filter(Boolean).join(', '),
      country: origin.country,
      status: shipment.status === 'in_progress' || shipment.status === 'complete' ? 'completed' : 'pending',
      statusLabel: shipment.status === 'in_progress' || shipment.status === 'complete' ? 'Départ effectué' : 'Départ prévu',
      time: shipment.pickupDate,
    },
    ...trackingWaypoints.map((stop: any) => ({
      id: stop.id,
      stopId: stop.id,
      kind: stop.label || stopTypeLabelFr(stop),
      title: stop.location?.name || `Arrêt ${stop.sequenceNumber}`,
      subtitle: [stop.location?.city, stop.location?.state].filter(Boolean).join(', '),
      country: stop.location?.country,
      distanceKmFromPrevious: stop.distanceKmFromPrevious ?? null,
      status: stop.status || 'pending',
      statusLabel: CARGO_STATUS_LABELS[stop.status] || 'En attente',
      time: stop.actualArrival || stop.estimatedArrival,
    })),
    {
      id: 'destination',
      stopId: destinationStop?.id,
      kind: 'Destination',
      title: destination.name || destination.city || 'Arrivée',
      subtitle: [destination.city, destination.state].filter(Boolean).join(', '),
      country: destination.country,
      distanceKmFromPrevious: destinationStop?.distanceKmFromPrevious ?? null,
      status: shipment.status === 'complete' ? 'completed' : 'pending',
      statusLabel: shipment.status === 'complete' ? 'Livré' : 'Arrivée prévue',
      time: shipment.deliveryDate,
    },
  ];

  const filteredEligibleOrders = eligibleSearch.trim()
    ? eligibleOrders.filter(o => {
        const q = eligibleSearch.toLowerCase();
        const orderNum = (o.orderNumber || '').toLowerCase();
        const customerName = (o.customer?.name || '').toLowerCase();
        const destLabel = o.destination ? `${o.destination.city}, ${o.destination.state || ''}`.toLowerCase() : '';
        return orderNum.includes(q) || customerName.includes(q) || destLabel.includes(q);
      })
    : eligibleOrders;

  const tabs = [
    { value: 'details', label: 'Détails', Icon: Info },
    { value: 'events', label: 'Événements', Icon: Clock },
    { value: 'notes', label: 'Notes', Icon: MessageSquare },
    { value: 'activity', label: 'Activité', Icon: Activity },
    { value: 'orders', label: 'Commandes', Icon: Box },
    { value: 'documents', label: 'Documents', Icon: FileText },
    { value: 'financials', label: 'Finances', Icon: CreditCard },
    { value: 'cargo', label: 'Marchandise', Icon: Package },
    { value: 'telemetry', label: 'Télémétrie', Icon: Thermometer },
    { value: 'sla', label: 'SLA', Icon: Timer },
    { value: 'carrier-tracking', label: 'Transporteurs', Icon: Target },
    // Sharing is a separate grant: an operator who can edit a shipment is not automatically
    // trusted to put it in front of someone outside the organisation.
    ...(hasPermission('shipments:share')
       ? [{ value: 'shared-links', label: 'Liens partagés', Icon: Share2 }]
       : []),
  ];
  const activeTabIndex = Math.max(0, tabs.findIndex((tab) => tab.value === activeTab));
  const activeTabMeta = tabs[activeTabIndex] || tabs[0];
  const ActiveTabIcon = activeTabMeta.Icon;
  const scrollTabRail = (direction: -1 | 1) => {
    const list = tabsListRef.current;
    if (!list) return;
    list.scrollBy({
      left: direction * Math.max(180, list.clientWidth * 0.7),
      behavior: 'smooth',
    });
  };

  const printDate = (value: any) => (
    value ? new Date(value).toLocaleDateString('fr-FR') : EMPTY_VALUE
  );

  return (
    <>
      <div className="hidden print:block">
        <PrintHeader
          title="Fiche voyage"
          subtitle="Détail opérationnel du voyage"
          reference={shipment.reference || id}
          meta={[
            { label: 'Statut', value: shipmentStatusLabel(shipment.status || 'draft') },
            { label: 'Client', value: shipment.customer?.name || EMPTY_VALUE },
            { label: 'Transporteur', value: shipment.carrier?.name || EMPTY_VALUE },
            { label: 'Mode', value: shipment.serviceLevel || EMPTY_VALUE },
            { label: 'Départ prévu', value: printDate(shipment.pickupDate) },
            { label: 'Livraison prévue', value: printDate(shipment.deliveryDate) },
          ]}
        />

        <div className="space-y-5 text-sm">
          <section className="print-avoid-break">
            <h2 className="mb-3 text-base font-semibold uppercase tracking-wide">Itinéraire</h2>
            <div className="grid grid-cols-2 gap-5">
              <div className="space-y-2 rounded-md border border-border p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Origine</div>
                <div className="font-semibold">{origin.name || EMPTY_VALUE}</div>
                <div>{[origin.address1, origin.city, origin.state, origin.country].filter(Boolean).join(', ') || EMPTY_VALUE}</div>
                {shipment.pickupWindowStart && (
                  <div className="text-xs text-muted-foreground">
                    Fenêtre d’enlèvement : {new Date(shipment.pickupWindowStart).toLocaleString('fr-FR')}
                    {shipment.pickupWindowEnd ? ` – ${new Date(shipment.pickupWindowEnd).toLocaleString('fr-FR')}` : ''}
                  </div>
                )}
              </div>
              <div className="space-y-2 rounded-md border border-border p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Destination</div>
                <div className="font-semibold">{destination.name || EMPTY_VALUE}</div>
                <div>{[destination.address1, destination.city, destination.state, destination.country].filter(Boolean).join(', ') || EMPTY_VALUE}</div>
                {shipment.deliveryWindowStart && (
                  <div className="text-xs text-muted-foreground">
                    Fenêtre de livraison : {new Date(shipment.deliveryWindowStart).toLocaleString('fr-FR')}
                    {shipment.deliveryWindowEnd ? ` – ${new Date(shipment.deliveryWindowEnd).toLocaleString('fr-FR')}` : ''}
                  </div>
                )}
              </div>
            </div>
            {(() => {
              const sortedStops = [...(shipment.stops || [])].sort(
                (a: any, b: any) => a.sequenceNumber - b.sequenceNumber,
              );
              const waypoints = sortedStops.length > 2 ? sortedStops.slice(1, -1) : [];
              if (waypoints.length === 0) return null;
              return (
                <div className="mt-3">
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Points de passage ({waypoints.length})
                  </div>
                  <ul className="list-inside list-disc space-y-1">
                    {waypoints.map((stop: any, i: number) => (
                      <li key={stop.id}>
                        {stop.location
                          ? [stop.location.name, stop.location.city, stop.location.state].filter(Boolean).join(', ')
                          : `Arrêt ${i + 1}`}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </section>

          <section className="print-avoid-break">
            <h2 className="mb-3 text-base font-semibold uppercase tracking-wide">Détails du transport</h2>
            <div className="grid grid-cols-3 gap-4">
              <Detail label="N° PRO" value={shipment.proNumber || EMPTY_VALUE} />
              <Detail label="N° CMR" value={shipment.cmrNumber || EMPTY_VALUE} />
              <Detail label="Devise" value={shipment.currency || EMPTY_VALUE} />
              <Detail
                label="Camion"
                value={shipment.loads?.[0]?.vehicle
                  ? `${shipment.loads[0].vehicle.plate} (${shipment.loads[0].vehicle.type})`
                  : EMPTY_VALUE}
              />
              <Detail label="Remorque" value={shipment.loads?.[0]?.trailer?.plate || EMPTY_VALUE} />
              <Detail label="Chauffeur" value={shipment.loads?.[0]?.driver?.name || EMPTY_VALUE} />
              <Detail
                label="Équipement requis"
                value={shipment.requiredEquipmentType
                  ? EQUIPMENT_TYPE_LABELS[shipment.requiredEquipmentType] || shipment.requiredEquipmentType
                  : EMPTY_VALUE}
              />
              <Detail
                label="Facture"
                value={shipment.invoice?.invoiceNumber || EMPTY_VALUE}
              />
              <Detail
                label="Frais de déplacement"
                value={((shipment.travelExpensesCents || 0) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
              />
            </div>
            {(shipment.tempControlled || shipment.hazmat || shipment.humidityControlled) && (
              <div className="mt-4 grid grid-cols-3 gap-4">
                {shipment.tempControlled && (
                  <Detail label="Température" value={`${shipment.tempMinC ?? '?'}°C à ${shipment.tempMaxC ?? '?'}°C`} />
                )}
                {shipment.humidityControlled && (
                  <Detail label="Humidité" value={`${shipment.humidityMinPct ?? '?'}% à ${shipment.humidityMaxPct ?? '?'}%`} />
                )}
                {shipment.hazmat && (
                  <Detail
                    label="Matières dangereuses"
                    value={[shipment.unNumber, shipment.hazmatClass, shipment.packingGroup].filter(Boolean).join(' / ') || 'Oui'}
                  />
                )}
              </div>
            )}
          </section>

          {orders.length > 0 && (
            <section className="print-avoid-break">
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide">Commandes ({orders.length})</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Commande</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Trajet</TableHead>
                    <TableHead>Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((os: any) => {
                    const order = os.order || {};
                    return (
                      <TableRow key={os.id}>
                        <TableCell className="font-medium">{order.orderNumber || '-'}</TableCell>
                        <TableCell>{order.customer?.name || '-'}</TableCell>
                        <TableCell>
                          {order.origin ? [order.origin.city, order.origin.state].filter(Boolean).join(', ') : '-'}
                          {' → '}
                          {order.destination ? [order.destination.city, order.destination.state].filter(Boolean).join(', ') : '-'}
                        </TableCell>
                        <TableCell>{deliveryStatusLabel(order.deliveryStatus)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </section>
          )}
        </div>

        <PrintFooter note={`Voyage ${shipment.reference || id}`} />
      </div>

      <div className="space-y-6 print:hidden">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/shipments')} className="-ml-3">
          <ArrowLeft className="h-4 w-4" />
          Voyages
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{shipment.reference || id}</h1>
            {(() => {
              const status = shipment.status || 'draft';
              const readiness = validateShipmentReadiness(shipment, shipmentType);
              const targets = allowedTransitions(status);
              const isForward = (to: string) => {
                const order = ['draft', 'ready', 'in_progress', 'complete'];
                return order.indexOf(to) > order.indexOf(status);
              };
              return (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 px-2"
                      disabled={transitioning || targets.length === 0}
                      title="Changer le statut du voyage"
                    >
                      <Badge variant={shipmentStatusVariant(status)}>{shipmentStatusLabel(status)}</Badge>
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-72">
                    <DropdownMenuLabel>Passer le voyage à</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {targets.map(to => {
                      // Forward moves into ready/in_progress/complete are gated.
                      const blocked = isForward(to) && to !== 'draft' && !readiness.isValid;
                      return (
                        <DropdownMenuItem
                          key={to}
                          disabled={blocked || transitioning}
                          onSelect={(e) => {
                            if (blocked) { e.preventDefault(); return; }
                            handleTransition(to);
                          }}
                          className="flex flex-col items-start gap-1"
                        >
                          <span className="font-medium">{shipmentStatusLabel(to)}</span>
                          {blocked && (
                            <span className="text-xs text-muted-foreground">
                              Manquants : {readiness.missing.map(f => SHIPMENT_FIELD_LABELS[f] ?? f).join(', ')}
                            </span>
                          )}
                        </DropdownMenuItem>
                      );
                    })}
                    {targets.length === 0 && (
                      <DropdownMenuItem disabled>Aucune transition disponible</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            })()}
            {shipment.hasException && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                Exception
              </Badge>
            )}
            {shipmentType && <Badge variant="muted">{shipmentType.name}</Badge>}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
            {shipment.proNumber && <span>N° PRO {shipment.proNumber}</span>}
            {shipment.cmrNumber && <span>N° CMR {shipment.cmrNumber}</span>}
            {shipment.customer?.name && <span>{shipment.customer.name}</span>}
            {shipment.carrier?.name && <span>· {shipment.carrier.name}</span>}
            {shipment.consolidationShipment?.consolidation && (
              <span>
                · Regroupé avec{' '}
                <Link to={`/consolidations/${shipment.consolidationShipment.consolidation.id}`} className="text-primary hover:underline">
                  {shipment.consolidationShipment.consolidation.reference}
                </Link>
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <Button variant="outline" size="sm" onClick={() => navigate(`/shipments/${id}/edit`)}>
            <Edit className="h-4 w-4" />
            Modifier
          </Button>
          {hasPermission('shipments:share') && (
            <Button variant="outline" size="sm" onClick={() => setShareDialogOpen(true)}>
              <Share2 className="h-4 w-4" />
              Partager
            </Button>
          )}
          <Button variant="gradient" size="sm" onClick={() => setActiveTab('carrier-tracking')}>
            <Target className="h-4 w-4" />
            Suivre
          </Button>
          {hasPermission('shipments:write') && !shipment.archived && !shipment.deletedAt && (
            <Button variant="outline" size="sm" onClick={handleArchive} disabled={archiving}>
              {archiving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
              Archiver
            </Button>
          )}
          {hasPermission('shipments:delete') && !shipment.deletedAt && (
            <Button variant="outline" size="sm" onClick={() => setConfirmDelete(true)} disabled={deleting}
              className="text-destructive hover:text-destructive">
              <Trash2 className="h-4 w-4" />
              Supprimer
            </Button>
          )}
        </div>
      </div>

      {/* Archived banner */}
      {shipment.archived && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-warning/30 bg-warning/10 p-4 text-sm">
          <Archive className="h-5 w-5 text-warning" />
          <div className="flex-1">
            <span className="font-medium text-warning">Ce voyage est archivé.</span>
            <span className="ml-1 text-muted-foreground">Il n’apparaît pas dans les listes de voyages actifs.</span>
          </div>
          {hasPermission('shipments:delete') && (
            <Button variant="outline" size="sm" onClick={handleUnarchive} disabled={unarchiving}>
              {unarchiving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArchiveRestore className="h-4 w-4" />}
              Désarchiver
            </Button>
          )}
        </div>
      )}

      {!shipment.archived && !shipment.deletedAt && (() => {
        const st = shipment.status || 'draft';
        const action =
          st === 'draft' ? { title: 'Compléter le brouillon', desc: 'Vérifiez les informations du voyage puis passez-le à « Prêt ».', cta: 'Voir les détails', tab: 'details' as string | null } :
          st === 'ready' ? { title: 'Démarrer le voyage', desc: 'Confirmez le transporteur et les détails, puis passez le voyage en cours.', cta: 'Voir le suivi', tab: 'carrier-tracking' as string | null } :
          st === 'in_progress' ? { title: 'Suivre la livraison', desc: 'Surveillez la progression, gérez les documents et clôturez à la livraison.', cta: 'Ouvrir le suivi', tab: 'carrier-tracking' as string | null } :
          st === 'complete' ? { title: 'Voyage terminé', desc: 'Contrôlez les documents et la facturation associée.', cta: 'Voir les documents', tab: 'documents' as string | null } :
          null;
        if (!action) return null;
        return (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-semibold">Prochaine action</p>
                <p className="text-sm text-foreground mt-1">{action.title}</p>
                <p className="text-sm text-muted-foreground mt-1">{action.desc}</p>
              </div>
              {action.tab && (
                <Button variant="outline" size="sm" onClick={() => setActiveTab(action.tab as any)}>
                  {action.cta}
                </Button>
              )}
            </CardContent>
          </Card>
        );
      })()}

      {/* Soft-delete confirmation (admin) */}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer ce voyage ?</DialogTitle>
            <DialogDescription>
              {shipment.reference || id} sera retiré de toutes les vues. L’enregistrement est conservé
              pour l’audit mais ne peut pas être restauré depuis l’interface. C’est différent de l’archivage.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>Annuler</Button>
            <Button variant="destructive" onClick={handleSoftDelete} disabled={deleting}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Supprimer le voyage
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add order to shipment */}
      <Dialog open={addOrderOpen} onOpenChange={setAddOrderOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Ajouter une commande à {shipment.reference || 'ce voyage'}</DialogTitle>
            <DialogDescription>
              Seules les commandes vérifiées ayant la même origine et le même client que ce voyage sont éligibles.
            </DialogDescription>
          </DialogHeader>
          {eligibleOrders.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Rechercher des commandes éligibles..."
                value={eligibleSearch}
                onChange={e => setEligibleSearch(e.target.value)}
                className="pl-9"
                autoFocus
              />
            </div>
          )}
          <div className="max-h-[50vh] overflow-y-auto -mx-1 px-1">
            {eligibleLoading ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : eligibleOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Aucune commande éligible. Les commandes doivent être validées, partager l’origine et le client de ce voyage, et ne pas déjà être liées à un voyage.
              </p>
            ) : filteredEligibleOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Aucune commande éligible ne correspond à « {eligibleSearch} ».
              </p>
            ) : (
              <div className="space-y-1">
                {filteredEligibleOrders.map(o => (
                  <label
                    key={o.id}
                    className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/40"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 cursor-pointer accent-primary"
                      checked={selectedOrderIds.has(o.id)}
                      onChange={() => toggleEligibleOrder(o.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{o.orderNumber}</span>
                      <span className="block text-xs text-muted-foreground">
                        {o.customer?.name} &middot; vers {o.destination ? `${o.destination.city}, ${o.destination.state || ''}` : 'destination inconnue'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOrderOpen(false)} disabled={addingOrders}>Annuler</Button>
            <Button onClick={handleAddOrders} disabled={addingOrders || selectedOrderIds.size === 0}>
              {addingOrders ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Ajouter {selectedOrderIds.size > 0 ? selectedOrderIds.size : ''} commande{selectedOrderIds.size === 1 ? '' : 's'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LaneStopsMismatch shipment={shipment} onChanged={() => loadShipment(false)} />

      {/* Route Deviation Alert */}
      {routeDeviation && (
        <div
          className={cn(
            'flex items-start gap-3 rounded-md border p-4 text-sm',
            routeDeviation.severity === 'critical'
              ? 'border-destructive/30 bg-destructive/10 text-destructive'
              : 'border-warning/30 bg-warning/10 text-warning',
          )}
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <strong>Écart d’itinéraire détecté</strong>
            <p className="mt-1">
              Ce voyage est à <strong>{(routeDeviation.deviationMeters / 1000).toFixed(1)} km</strong> de
              l’itinéraire prévu (couloir : {(routeDeviation.corridorMeters / 1000).toFixed(1)} km).
              {routeDeviation.severity === 'critical' && ' Écart critique.'}
            </p>
            {shipment.laneId && (
              <Link to={`/lanes/${shipment.laneId}`} className="mt-1 inline-block text-xs underline">
                Voir l’itinéraire prévu
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Route summary + map */}
      <Card className="overflow-hidden p-0">
        <div className="grid gap-4 p-4 pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(250px,0.8fr)]">
          <div className="flex min-w-0 flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Suivi du voyage
              </span>
              <Badge variant={shipmentStatusVariant(shipment.status || 'draft')}>
                {shipmentStatusLabel(shipment.status || 'draft')}
              </Badge>
              {shipment.hasException && (
                <Badge variant="destructive">
                  <AlertTriangle className="mr-1 h-3 w-3" />
                  Incident
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-info ring-4 ring-info/10" />
                  Départ
                  <CountryFlag country={origin.country} />
                </div>
                <div className="truncate text-sm font-semibold">
                  {origin.city || origin.name || 'Origine'}{origin.state ? `, ${origin.state}` : ''}
                </div>
              </div>
              <div className="flex w-12 items-center text-primary/70" aria-hidden="true">
                <span className="h-px flex-1 border-t border-dashed border-current" />
                <ArrowLeft className="h-4 w-4 rotate-180" />
              </div>
              <div className="min-w-0 text-right">
                <div className="mb-1 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                  Arrivée
                  <CountryFlag country={destination.country} />
                  <span className="h-2 w-2 shrink-0 rounded-full bg-success ring-4 ring-success/10" />
                </div>
                <div className="truncate text-sm font-semibold">
                  {destination.city || destination.name || 'Destination'}{destination.state ? `, ${destination.state}` : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {shipment.pickupDate && `Chargement ${formatDateFr(shipment.pickupDate)}`}
                {shipment.pickupDate && shipment.deliveryDate && <span aria-hidden="true">·</span>}
                {shipment.deliveryDate && `Livraison ${formatDateFr(shipment.deliveryDate)}`}
                {!shipment.pickupDate && !shipment.deliveryDate && 'Dates non planifiées'}
              </span>
              <span className="flex items-center gap-1.5" aria-live="polite">
                <Crosshair className={cn('h-3.5 w-3.5', hasCurrentCoords ? 'text-success' : 'text-muted-foreground')} />
                {hasCurrentCoords && shipment.lastLocationAt
                  ? `Position reçue le ${formatDateTimeFr(shipment.lastLocationAt)}`
                  : hasCurrentCoords
                    ? 'Position GPS disponible'
                    : 'En attente de position GPS'}
              </span>
            </div>
          </div>

          <div className="relative flex min-h-36 flex-col justify-between overflow-hidden rounded-xl border border-border bg-gradient-to-br from-muted/60 via-card to-primary/5 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {primaryLoad?.vehicle ? 'Camion affecté' : primaryLoad?.trailer ? 'Remorque affectée' : 'Véhicule affecté'}
                </div>
                <div className="mt-1 truncate text-sm font-semibold">
                  {primaryLoad?.vehicle?.plate || primaryLoad?.trailer?.plate || 'Affectation à compléter'}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {primaryLoad?.vehicle?.type
                    ? [
                        EQUIPMENT_TYPE_LABELS[primaryLoad.vehicle.type] || primaryLoad.vehicle.type,
                        primaryLoad.trailer?.plate ? `Remorque ${primaryLoad.trailer.plate}` : null,
                      ].filter(Boolean).join(' · ')
                    : primaryLoad?.trailer?.type || shipment.carrier?.name || 'Transport routier'}
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-border bg-background/80 px-2 py-1 text-[10px] font-medium text-muted-foreground">
                Visuel indicatif
              </span>
            </div>
            <img
              src={vehicleIllustration.src}
              alt={vehicleIllustration.alt}
              width={320}
              height={125}
              loading="lazy"
              decoding="async"
              className="mx-auto h-20 w-full object-contain sm:h-24"
            />
            <div className="flex min-w-0 items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <img
                  src="/images/driver-placeholder.svg"
                  alt=""
                  aria-hidden="true"
                  width={28}
                  height={28}
                  loading="lazy"
                  decoding="async"
                  className="h-7 w-7 shrink-0 rounded-full border border-border object-cover"
                />
                <span className="truncate">
                  Chauffeur <span className="font-medium text-foreground">{primaryLoad?.driver?.name || 'Non affecté'}</span>
                </span>
              </span>
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                {shipment.reference || '—'}
              </span>
            </div>
          </div>
        </div>
        <div
          className="h-1 bg-muted"
          role="progressbar"
          aria-label="Progression du voyage"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(routeProgressPct(shipment.pickupDate, shipment.deliveryDate, shipment.status))}
        >
          <div
            className="h-full bg-success transition-[width]"
            style={{ width: `${routeProgressPct(shipment.pickupDate, shipment.deliveryDate, shipment.status)}%` }}
          />
        </div>

        <div className="grid gap-4 p-4 pt-3 lg:grid-cols-[minmax(240px,0.72fr)_minmax(0,1.8fr)]">
          <aside className="rounded-xl border border-border bg-card p-4" aria-label="Étapes de l’itinéraire">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Étapes de l’itinéraire</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {trackingWaypoints.length === 0
                    ? 'Départ et destination'
                    : `${trackingWaypoints.length} arrêt${trackingWaypoints.length > 1 ? 's' : ''} intermédiaire${trackingWaypoints.length > 1 ? 's' : ''}`}
                </p>
              </div>
              <Badge variant="muted">{routeTimeline.length}</Badge>
            </div>

            <ol className="max-h-80 space-y-0 overflow-y-auto pr-1">
              {routeTimeline.map((stop: any, index: number) => {
                const isComplete = stop.status === 'completed';
                const isActive = stop.status === 'arrived' || stop.status === 'in_progress';
                return (
                  <li key={stop.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {index < routeTimeline.length - 1 && (
                      <span className="absolute bottom-0 left-2 top-4 w-px bg-border" aria-hidden="true" />
                    )}
                    <span
                      className={cn(
                        'relative z-10 mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                        isComplete
                          ? 'border-success bg-success text-success-foreground'
                          : isActive
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-muted text-muted-foreground',
                      )}
                      aria-hidden="true"
                    >
                      {isComplete ? <CheckCircle2 className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {stop.kind}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <CountryFlag country={stop.country} />
                          <span className={cn(
                            'text-[10px] font-medium',
                            isComplete ? 'text-success' : isActive ? 'text-primary' : 'text-muted-foreground',
                          )}>
                            {stop.statusLabel}
                          </span>
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-sm font-medium">{stop.title}</div>
                      {stop.subtitle && (
                        <div className="truncate text-xs text-muted-foreground">{stop.subtitle}</div>
                      )}
                      {stop.time && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {formatDateTimeFr(stop.time)}
                        </div>
                      )}
                      {stop.stopId && (
                        <div className="mt-2 rounded-lg bg-muted/40 px-2.5 py-2">
                          <div className="text-[10px] font-medium text-muted-foreground">
                            KM réels depuis l’étape précédente
                          </div>
                          {hasPermission('shipments:write') ? (
                            <div className="mt-1.5 flex items-center gap-2">
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Kilomètres réels jusqu’à ${stop.title}`}
                                placeholder="KM"
                                value={stopDistanceDrafts[stop.stopId] ?? (stop.distanceKmFromPrevious == null ? '' : String(stop.distanceKmFromPrevious))}
                                onChange={(event) => setStopDistanceDrafts((previous) => ({
                                  ...previous,
                                  [stop.stopId]: event.target.value,
                                }))}
                                className="h-8 w-24 bg-background text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 px-2.5 text-xs"
                                disabled={savingStopDistanceId === stop.stopId}
                                onClick={() => saveStopDistance(stop.stopId)}
                              >
                                {savingStopDistanceId === stop.stopId ? 'Enregistrement…' : 'Enregistrer'}
                              </Button>
                              {stop.distanceKmFromPrevious != null && (
                                <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">Enregistré</span>
                              )}
                            </div>
                          ) : (
                            <div className="mt-1 text-xs font-semibold">
                              {stop.distanceKmFromPrevious == null
                                ? 'Non renseigné'
                                : `${stop.distanceKmFromPrevious.toLocaleString('fr-FR')} km`}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3">
              <div className="rounded-lg bg-muted/50 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Commandes</div>
                <div className="mt-0.5 text-sm font-semibold">{orders.length}</div>
              </div>
              <div className="rounded-lg bg-muted/50 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Arrêts</div>
                <div className="mt-0.5 text-sm font-semibold">{trackingWaypoints.length}</div>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-2">
            {hasAnyCoords ? (
              <>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <label className="flex cursor-pointer select-none items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={showLane}
                      onChange={(e) => setShowLane(e.target.checked)}
                      className="h-4 w-4 rounded border border-input bg-background accent-primary"
                    />
                    <span className="inline-block h-0.5 w-4 rounded-full" style={{ background: COLOR_INFO }} />
                    Ligne
                  </label>
                  {laneRoute?.waypoints?.length > 0 && (
                    <label className="flex cursor-pointer select-none items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showRoute}
                        onChange={(e) => setShowRoute(e.target.checked)}
                        className="h-4 w-4 rounded border border-input bg-background accent-primary"
                      />
                      <span className="inline-block h-0.5 w-4 rounded-full" style={{ background: COLOR_ROUTE }} />
                      Itinéraire prévu
                    </label>
                  )}
                  {hasCurrentCoords && (
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_PRIMARY }} />
                      Position actuelle
                    </span>
                  )}
                  {shipment.laneId && laneRoute === null && (
                    <Link to={`/lanes/${shipment.laneId}/edit`} className="ml-auto text-muted-foreground underline">
                      Planifier un itinéraire pour cette ligne
                    </Link>
                  )}
                </div>
                <div className="overflow-hidden rounded-xl border border-border shadow-sm">
                  <MapView
                    markers={allMapMarkers}
                    polylines={mapPolylines}
                    fitTo={mapFitTo}
                    height={360}
                    ariaLabel={`Carte de l’itinéraire du voyage ${shipment.reference || ''}`}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-muted-foreground">
                  <span>Carte opérationnelle · positions issues des données de suivi</span>
                  {hasCurrentCoords && shipment.lastLocationAt && (
                    <span aria-live="polite">Dernier signal : {formatDateTimeFr(shipment.lastLocationAt)}</span>
                  )}
                </div>
              </>
            ) : (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-primary shadow-sm">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold">La carte s’affichera dès réception des coordonnées</div>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    Les étapes restent visibles à gauche. Une intégration transporteur ou un appareil IoT affecté peut transmettre la position GPS.
                  </p>
                </div>
                {shipment.laneId && laneRoute === null && (
                  <Link to={`/lanes/${shipment.laneId}/edit`} className="text-xs font-medium text-primary hover:underline">
                    Planifier l’itinéraire de cette ligne
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="sticky top-16 z-10 -mx-4 px-4 py-2 md:-mx-8 md:px-8 print:hidden">
          <div className="rounded-2xl border border-border bg-background/95 p-2 shadow-sm backdrop-blur-md">
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <ActiveTabIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Navigation du voyage
                  </div>
                  <div className="truncate text-sm font-semibold">{activeTabMeta.label}</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="mr-1 hidden text-xs tabular-nums text-muted-foreground sm:inline">
                  {activeTabIndex + 1} / {tabs.length}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Faire défiler les sections vers la gauche"
                  title="Sections précédentes"
                  onClick={() => scrollTabRail(-1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Faire défiler les sections vers la droite"
                  title="Sections suivantes"
                  onClick={() => scrollTabRail(1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <TabsList
              ref={tabsListRef}
              aria-label="Sections de la fiche voyage"
            >
              {tabs.map(({ value, label, Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  title={label}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </div>

        <TabsContent value="details" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Informations générales</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 p-4 pt-0 text-sm sm:grid-cols-2">
                <Detail label="Référence" value={shipment.reference || EMPTY_VALUE} />
                <Detail
                  label="Statut"
                  value={
                    <Badge variant={shipmentStatusVariant(shipment.status || 'draft')}>
                      {shipmentStatusLabel(shipment.status || 'draft')}
                    </Badge>
                  }
                />
                <Detail label="Client" value={shipment.customer?.name || EMPTY_VALUE} />
                <Detail label="Transporteur" value={shipment.carrier?.name || EMPTY_VALUE} />
                <Detail label="Type de voyage" value={shipmentType?.name || EMPTY_VALUE} />
                <Detail label="Mode de transport" value={shipment.serviceLevel || EMPTY_VALUE} />
                <Detail label="N° PRO" value={shipment.proNumber || EMPTY_VALUE} />
                <Detail label="N° CMR" value={shipment.cmrNumber || EMPTY_VALUE} />
                <Detail label="Devise" value={shipment.currency || EMPTY_VALUE} />
                <Detail
                  label="Ligne"
                  value={
                    shipment.laneId ? (
                      <Link to={`/lanes/${shipment.laneId}`} className="text-primary hover:underline">
                        {shipment.lane?.name || 'Voir la ligne'}
                      </Link>
                    ) : EMPTY_VALUE
                  }
                />
                <Detail
                  label="Facture"
                  value={
                    shipment.invoice ? (
                      <Link to={`/finance/invoices/${shipment.invoice.id}`} className="text-primary hover:underline">
                        {shipment.invoice.invoiceNumber}
                      </Link>
                    ) : EMPTY_VALUE
                  }
                />
                <Detail
                  label="Frais de déplacement"
                  value={formatMoneyFr(shipment.travelExpensesCents, shipmentCurrency)}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Dates et chargement</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 p-4 pt-0 text-sm sm:grid-cols-2">
                <Detail label="Date de chargement" value={formatDateFr(shipment.pickupDate)} />
                <Detail label="Date de déchargement" value={formatDateFr(shipment.deliveryDate)} />
                <Detail
                  label="Fenêtre de chargement"
                  value={formatWindowFr(shipment.pickupWindowStart, shipment.pickupWindowEnd)}
                />
                <Detail
                  label="Fenêtre de déchargement"
                  value={formatWindowFr(shipment.deliveryWindowStart, shipment.deliveryWindowEnd)}
                />
                <Detail label="Créé le" value={formatDateTimeFr(shipment.createdAt)} />
                <Detail label="Mis à jour le" value={formatDateTimeFr(shipment.updatedAt)} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Affectation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-4 pt-0 text-sm">
                {loads.length === 0 ? (
                  <div className="flex items-start gap-3 rounded-md border border-dashed border-border bg-muted/20 p-4 text-muted-foreground">
                    <Truck className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <div className="font-medium text-foreground">Aucune affectation</div>
                      <p className="mt-0.5 text-xs">
                        Aucun camion, remorque ou chauffeur n’est encore affecté à ce voyage. Utilisez « Modifier » pour compléter l’affectation.
                      </p>
                    </div>
                  </div>
                ) : (
                  loads.map((load: any, index: number) => (
                    <div
                      key={load.id || index}
                      className={cn('grid gap-4 sm:grid-cols-3', index > 0 && 'border-t border-border pt-4')}
                    >
                      <Detail
                        label="Camion"
                        value={
                          load.vehicle
                            ? `${load.vehicle.plate}${load.vehicle.type ? ` · ${EQUIPMENT_TYPE_LABELS[load.vehicle.type] || load.vehicle.type}` : ''}`
                            : EMPTY_VALUE
                        }
                      />
                      <Detail label="Remorque" value={load.trailer?.plate || EMPTY_VALUE} />
                      <Detail label="Chauffeur" value={load.driver?.name || EMPTY_VALUE} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Restrictions et équipement</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 p-4 pt-0 text-sm sm:grid-cols-2">
                <Detail
                  label="Équipement requis"
                  value={
                    shipment.requiredEquipmentType
                      ? EQUIPMENT_TYPE_LABELS[shipment.requiredEquipmentType] || shipment.requiredEquipmentType
                      : 'Aucun'
                  }
                />
                <Detail
                  label="Contrôle de température"
                  value={
                    shipment.tempControlled
                      ? `De ${shipment.tempMinC ?? '?'} °C à ${shipment.tempMaxC ?? '?'} °C`
                      : 'Non requis'
                  }
                />
                <Detail
                  label="Contrôle d’humidité"
                  value={
                    shipment.humidityControlled
                      ? `De ${shipment.humidityMinPct ?? '?'} % à ${shipment.humidityMaxPct ?? '?'} %`
                      : 'Non requis'
                  }
                />
                <Detail
                  label="Matières dangereuses"
                  value={
                    shipment.hazmat
                      ? [shipment.unNumber, shipment.hazmatClass, shipment.packingGroup].filter(Boolean).join(' / ') || 'Oui'
                      : 'Non'
                  }
                />
                {shipment.hazmat && shipment.properShippingName && (
                  <Detail label="Désignation officielle" value={shipment.properShippingName} />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Itinéraire</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 p-4 pt-0 text-sm md:grid-cols-2">
                <div className="space-y-3 rounded-md border border-border p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <span className="inline-block h-2 w-2 rounded-full bg-info" />
                    Origine
                  </div>
                  <Detail label="Site" value={origin.name || EMPTY_VALUE} />
                  <Detail label="Adresse" value={formatAddressFr(origin)} />
                  <Detail
                    label="Contact"
                    value={[origin.contactName, origin.contactPhone, origin.contactEmail].filter(Boolean).join(' · ') || EMPTY_VALUE}
                  />
                  <Detail
                    label="Fenêtre de chargement"
                    value={formatWindowFr(shipment.pickupWindowStart, shipment.pickupWindowEnd)}
                  />
                </div>

                <div className="space-y-3 rounded-md border border-border p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <span className="inline-block h-2 w-2 rounded-full bg-success" />
                    Destination
                  </div>
                  <Detail label="Site" value={destination.name || EMPTY_VALUE} />
                  <Detail label="Adresse" value={formatAddressFr(destination)} />
                  <Detail
                    label="Contact"
                    value={[destination.contactName, destination.contactPhone, destination.contactEmail].filter(Boolean).join(' · ') || EMPTY_VALUE}
                  />
                  <Detail
                    label="Fenêtre de déchargement"
                    value={formatWindowFr(shipment.deliveryWindowStart, shipment.deliveryWindowEnd)}
                  />
                </div>

                {waypoints.length > 0 && (
                  <div className="space-y-3 rounded-md border border-border p-4 md:col-span-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <span className="inline-block h-2 w-2 rounded-full bg-warning" />
                      Points de passage ({waypoints.length})
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {waypoints.map((stop: any, i: number) => (
                        <Detail
                          key={stop.id}
                          label={`Arrêt ${i + 1}`}
                          value={
                            stop.location
                              ? [stop.location.name, stop.location.city, stop.location.state].filter(Boolean).join(', ')
                              : EMPTY_VALUE
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {(shipment.deviceAssignments || []).length > 0 && (
              <Card className="lg:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Appareils assignés</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0 text-sm">
                  <div className="flex flex-wrap gap-3">
                    {shipment.deviceAssignments.map((a: any) => (
                      <div
                        key={a.id}
                        className="flex min-w-[220px] items-center gap-3 rounded-md border border-border bg-muted/20 px-4 py-3"
                      >
                        <Radio className="h-9 w-9 shrink-0 text-muted-foreground" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold">
                              {a.device?.name || a.device?.externalId || 'Appareil'}
                            </span>
                            {a.purpose && (
                              <Badge variant="muted">{DEVICE_PURPOSE_LABELS[a.purpose] || a.purpose}</Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Assigné le {a.assignedAt ? new Date(a.assignedAt).toLocaleDateString('fr-FR') : EMPTY_VALUE}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="events" className="mt-4">
              {id && <EventsTab shipmentId={id} />}
            </TabsContent>

            <TabsContent value="notes" className="mt-4">
              {id && <NotesTab shipmentId={id} />}
            </TabsContent>

            <TabsContent value="activity" className="mt-4">
              {id && <ShipmentIssueActivity shipmentId={id} />}
            </TabsContent>

            <TabsContent value="orders" className="mt-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">Commandes ({orders.length})</CardTitle>
                    {shipment.serviceLevel && <Badge variant="muted">{shipment.serviceLevel}</Badge>}
                  </div>
                  {(shipment.status === 'draft' || shipment.status === 'ready') && hasPermission('orders:write') && (
                    <Button variant="outline" size="sm" onClick={openAddOrderModal}>
                      <Plus className="h-4 w-4" />
                      Ajouter une commande
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {orders.length === 0 ? (
                    <p className="text-muted-foreground">Aucune commande liée à ce voyage pour le moment.</p>
                  ) : (
                    orders.map((os: any) => {
                      const order = os.order || {};
                      const canModify = (shipment.status === 'draft' || shipment.status === 'ready') && hasPermission('orders:write');
                      const busy = orderActionBusyId === order.id;
                      return (
                        <div
                          key={os.id}
                          className="flex items-center gap-2 rounded-md px-2 py-2 -mx-2 hover:bg-muted/40"
                        >
                          <Link to={`/orders/${order.id}`} className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium">{order.orderNumber}</span>
                              <span className="text-muted-foreground">{order.customer?.name}</span>
                              <Badge variant={deliveryStatusVariant(order.deliveryStatus)}>{deliveryStatusLabel(order.deliveryStatus)}</Badge>
                              {order.serviceLevel && <Badge variant="muted">{order.serviceLevel}</Badge>}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                              <span>
                                {order.origin ? [order.origin.city, order.origin.state].filter(Boolean).join(', ') : '-'}
                                {' → '}
                                {order.destination ? [order.destination.city, order.destination.state].filter(Boolean).join(', ') : '-'}
                              </span>
                              {(order.requestedPickupDate || order.requestedDeliveryDate) && (
                                <span>
                                  {order.requestedPickupDate ? new Date(order.requestedPickupDate).toLocaleDateString('fr-FR') : '-'}
                                  {' - '}
                                  {order.requestedDeliveryDate ? new Date(order.requestedDeliveryDate).toLocaleDateString('fr-FR') : '-'}
                                </span>
                              )}
                              {order.pickupStop && order.pickupStop.sequenceNumber > 1 && (
                                <span>
                                  Enlèvement à l’arrêt {order.pickupStop.sequenceNumber}
                                  {order.pickupStop.location?.name ? ` · ${order.pickupStop.location.name}` : ''}
                                </span>
                              )}
                              {order.deliveryStop && (
                                <span>
                                  Livraison à l’arrêt {order.deliveryStop.sequenceNumber}
                                  {order.deliveryStop.location?.name ? ` · ${order.deliveryStop.location.name}` : ''}
                                </span>
                              )}
                              {order.deliveryStatus === 'delivered' && order.deliveredAt && (
                                <span>Livré le {new Date(order.deliveredAt).toLocaleString('fr-FR')}</span>
                              )}
                            </div>
                          </Link>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                disabled={busy}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                                title="Actions de la commande"
                              >
                                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => navigate(`/orders/${order.id}`)}>
                                <Eye className="h-4 w-4" />
                                Voir le détail
                              </DropdownMenuItem>
                              {canModify && (
                                <DropdownMenuItem onSelect={() => handleRemoveOrder(order.id, order.orderNumber)}>
                                  <X className="h-4 w-4" />
                                  Retirer du voyage
                                </DropdownMenuItem>
                              )}
                              {hasPermission('orders:write') && (
                                <DropdownMenuItem
                                  onSelect={() => handleArchiveOrder(order.id, order.orderNumber)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Archive className="h-4 w-4" />
                                  Archiver la commande
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="documents" className="mt-4">
              <Card>
                <CardHeader className="flex flex-col gap-2 space-y-0">
                  <div className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">Documents</CardTitle>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="default"
                      size="sm"
                      disabled={generating !== null || (bolReadiness !== null && !bolReadiness.ready)}
                      onClick={() => handleGenerateDoc('bol')}
                      title={
                        bolReadiness && !bolReadiness.ready
                          ? `Connaissement indisponible : ${bolReadiness.missing.map(bolReadinessLabel).join(' ; ')}.`
                          : undefined
                      }
                    >
                      <FileText className="h-4 w-4" />
                      {generating === 'bol' ? 'Génération…' : 'Générer le B/L'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={generating !== null || (bolReadiness !== null && !bolReadiness.ready)}
                      onClick={() => handleGenerateDoc('customs')}
                      title={
                        bolReadiness && !bolReadiness.ready
                          ? `Formulaire douanier indisponible : ${bolReadiness.missing.map(bolReadinessLabel).join(' ; ')}.`
                          : undefined
                      }
                    >
                      <Globe className="h-4 w-4" />
                      {generating === 'customs' ? 'Génération…' : 'Formulaire douanier'}
                    </Button>
                    {shipment?.carrierId && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={generating !== null}
                        onClick={() => handleGenerateDoc('rate_confirmation')}
                      >
                        <Handshake className="h-4 w-4" />
                        {generating === 'rate_confirmation' ? 'Génération…' : 'Confirmation de tarif'}
                      </Button>
                    )}
                    {hasPermission('documents:generate') && (
                      <Button variant="outline" size="sm" onClick={() => setUploadDocOpen(true)}>
                        <Upload className="h-4 w-4" />
                        Téléverser
                      </Button>
                    )}
                  </div>
                  </div>
                  {bolReadiness && !bolReadiness.ready && (
                    <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <span className="font-medium">Le connaissement et le formulaire douanier ne sont pas encore disponibles.</span> Ils
                        nécessitent l’expéditeur, le destinataire et une description complète des marchandises avant d’être
                        générés :
                        <ul className="mt-1 list-inside list-disc">
                          {bolReadiness.missing.map((m, i) => (
                            <li key={i}>{bolReadinessLabel(m)}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="p-0">
                  {documents.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">
                      <Inbox className="mx-auto h-10 w-10 opacity-40" />
                      <p className="mt-2 text-sm">Aucun document pour le moment. Générez un connaissement (B/L) pour commencer.</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Document</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Créé le</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {documents.map((doc: any) => {
                          const typeVariant: Record<string, 'info' | 'warning' | 'muted'> = {
                            bol: 'info',
                            customs: 'warning',
                            label: 'muted',
                            attachment: 'muted',
                            rate_confirmation: 'info',
                          };
                          return (
                            <TableRow key={doc.id}>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <FileText className="h-4 w-4 text-destructive" />
                                  <span className="font-medium">{doc.fileName}</span>
                                  {doc.documentNumber && (
                                    <span className="text-xs text-muted-foreground">({doc.documentNumber})</span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge variant={typeVariant[doc.documentType] || 'muted'}>
                                  {DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm">{formatDateFr(doc.createdAt)}</TableCell>
                              <TableCell>
                                <div className="flex gap-1">
                                  {doc.documentType === 'bol' && (
                                    <Button asChild variant="ghost" size="icon" className="h-8 w-8" title="Voir le B/L">
                                      <Link to={`/documents/${doc.id}/view`}>
                                        <Eye className="h-4 w-4" />
                                      </Link>
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    title="Télécharger le PDF"
                                    disabled={downloadingDocId === doc.id}
                                    onClick={() => handleDownloadDoc(doc.id, doc.fileName)}
                                  >
                                    {downloadingDocId === doc.id ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Download className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="financials" className="mt-4">
              <FinancialsTab shipmentId={id!} hasBol={documents.some((d: any) => d.documentType === 'bol')} />
            </TabsContent>

            <TabsContent value="cargo" className="mt-4">
              <CargoTab shipmentId={id!} />
            </TabsContent>

            <TabsContent value="telemetry" className="mt-4">
              <TelemetryTab shipmentId={id!} deviceAssignments={shipment.deviceAssignments || []} />
            </TabsContent>

            <TabsContent value="sla" className="mt-4">
              <SlaTab shipmentId={id!} />
            </TabsContent>

            <TabsContent value="carrier-tracking" className="mt-4">
              <CarrierTrackingTab shipmentId={id!} />
            </TabsContent>

            {hasPermission('shipments:share') && (
              <TabsContent value="shared-links" className="mt-4">
                <ShipmentShareLinksTab
                  shipmentId={id!}
                  refreshKey={shareLinksVersion}
                  onShareClick={() => setShareDialogOpen(true)}
                />
              </TabsContent>
            )}
      </Tabs>

      {id && hasPermission('shipments:share') && (
        <ShareShipmentDialog
          shipmentId={id}
          open={shareDialogOpen}
          onOpenChange={setShareDialogOpen}
          onIssued={() => setShareLinksVersion(v => v + 1)}
        />
      )}
      {id && (
        <UploadDocumentDialog
          open={uploadDocOpen}
          onOpenChange={setUploadDocOpen}
          onUploaded={loadDocuments}
          entityOptions={{
            shipment: [{ id, label: shipment.reference || id }],
            order: [],
            carrier: [],
            customer: [],
          }}
          initialEntity={{ kind: 'shipment', id, label: shipment.reference || id }}
        />
      )}
      </div>
    </>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  );
}
