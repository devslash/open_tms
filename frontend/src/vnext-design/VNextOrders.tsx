import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock,
  Eye,
  FileText,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';

import { toast } from 'sonner';

import { API_URL } from '../api';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/ui/page-header';
import { deliveryStatusLabel, deliveryStatusVariant } from '@/lib/orderDeliveryStatus';
import { shipTogetherMode, shipTogetherProblem } from '@/lib/shipmentFromOrders';
import { EMPTY_VALUE, fmtDateShortFr, orderStatusLabel, pluralFr } from '@/lib/fr';

interface Order {
  id: string;
  orderNumber?: string;
  poNumber?: string;
  status: string;
  deliveryStatus?: string;
  customerId?: string;
  customer?: { name: string };
  originId?: string;
  destinationId?: string;
  origin?: { name: string; city: string; state: string };
  destination?: { name: string; city: string; state: string };
  requestedPickupDate?: string;
  requestedDeliveryDate?: string;
  serviceLevel?: string;
  // "ambient" (default), "refrigerated", or "frozen" — not a boolean.
  temperatureControl?: string;
  requiresHazmat?: boolean;
}

type StatusVariant = 'success' | 'info' | 'warning' | 'destructive' | 'muted';

// Order.status enum: pending, verified, assigned, issue, cancelled, archived
function orderStatusVariant(status: string): StatusVariant {
  const s = status?.toLowerCase().replace(/[_ ]/g, '');
  if (s === 'verified') return 'success';
  if (s === 'pending') return 'warning';
  if (s === 'assigned') return 'info';
  if (s === 'issue') return 'destructive';
  if (s === 'cancelled') return 'destructive';
  // Orthogonal to the lifecycle above — set by archive/unarchive, same
  // "Inactive" tone Carriers uses.
  if (s === 'archived') return 'destructive';
  return 'muted';
}

function formatDate(d?: string): string {
  return fmtDateShortFr(d);
}

// The create-shipment page loads these orders and fills the form in from them (#328).
function buildShipQueryString(...orders: Order[]): string {
  return new URLSearchParams({ orderIds: orders.map(o => o.id).join(',') }).toString();
}

const ORDERS_VIEW_KEY = 'vnext.orders.quickView';

export default function VNextOrders() {
  const navigate = useNavigate();
  const { hasPermission } = useCurrentUser();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(() => localStorage.getItem(ORDERS_VIEW_KEY) || 'all');
  const [deliveryFilter, setDeliveryFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([]);
  const [customerFilter, setCustomerFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkArchiving, setBulkArchiving] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  useEffect(() => {
    localStorage.setItem(ORDERS_VIEW_KEY, statusFilter);
  }, [statusFilter]);
  const [openIssueOrderIds, setOpenIssueOrderIds] = useState<Set<string>>(new Set());
  // LTL "Ship" flow: pick an existing eligible shipment instead of always
  // spinning up a new one, since LTL's whole economics depend on consolidating
  // several orders into one trailer rather than one order per shipment (FTL's
  // "Ship" instead goes straight to creating a new shipment, prefilled).
  const [shipOrder, setShipOrder] = useState<Order | null>(null);
  const [eligibleShipments, setEligibleShipments] = useState<any[]>([]);
  const [eligibleShipmentsLoading, setEligibleShipmentsLoading] = useState(false);
  const [eligibleShipmentSearch, setEligibleShipmentSearch] = useState('');
  const [selectedShipmentId, setSelectedShipmentId] = useState('');
  const [assigningToShipment, setAssigningToShipment] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        // Fetch archived orders too — excluded from the default "all
        // statuses" view (see `filtered` below) but reachable via the
        // Archived option so ops can look one up without an admin's
        // orders:delete permission. Restoring it still requires that
        // permission (gated in VNextOrderDetail's Unarchive button).
        const res = await fetch(`${API_URL}/api/v1/orders?includeArchived=true`);
        if (!res.ok) throw new Error(`Échec du chargement des commandes (${res.status})`);
        const json = await res.json();
        if (!cancelled) {
          setOrders(json.data || []);
          setError('');
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Échec du chargement des commandes');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/issues?sourceEntityType=order&status=open,in_progress&limit=500`)
      .then(r => r.json())
      .then(json => {
        const ids: string[] = (json.data || [])
          .map((issue: any) => issue.sourceEntityId)
          .filter(Boolean);
        setOpenIssueOrderIds(new Set(ids));
      })
      .catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/customers`)
      .then(r => r.json())
      .then(json => setCustomers((json.data || []).filter((c: any) => !c.archived)))
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => orders.filter(o => {
    const sNorm = o.status?.toLowerCase().replace(/[_ ]/g, '');
    if (statusFilter === 'all') {
      // "All statuses" means all active work, not literally everything —
      // archived orders only show up once someone explicitly asks for them.
      if (sNorm === 'archived') return false;
    } else if (sNorm !== statusFilter) {
      return false;
    }
    if (deliveryFilter !== 'all') {
      if (o.status?.toLowerCase() !== 'assigned') return false;
      const dNorm = o.deliveryStatus || 'none';
      if (dNorm !== deliveryFilter) return false;
    }
    if (modeFilter !== 'all' && o.serviceLevel?.toLowerCase() !== modeFilter) return false;
    if (customerFilter !== 'all' && o.customerId !== customerFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const orderNum = (o.orderNumber || o.id || '').toLowerCase();
      const customerName = o.customer?.name?.toLowerCase() || '';
      const originLabel = o.origin ? `${o.origin.city}, ${o.origin.state}`.toLowerCase() : '';
      const destLabel = o.destination ? `${o.destination.city}, ${o.destination.state}`.toLowerCase() : '';
      return orderNum.includes(q) || customerName.includes(q) || originLabel.includes(q) || destLabel.includes(q);
    }
    return true;
  }), [orders, statusFilter, deliveryFilter, modeFilter, customerFilter, search]);

  const filteredIds = useMemo(() => filtered.map(o => o.id), [filtered]);
  const selectedInView = filteredIds.filter(idv => selected.has(idv));
  const allSelected = filtered.length > 0 && selectedInView.length === filtered.length;
  // "Ship together" is only clickable for a set of orders that can share one shipment.
  const selectedOrders = useMemo(() => orders.filter(o => selected.has(o.id)), [orders, selected]);
  const shipTogetherBlocker = useMemo(() => shipTogetherProblem(selectedOrders), [selectedOrders]);
  const shipTogetherPlan = useMemo(() => shipTogetherMode(selectedOrders), [selectedOrders]);
  const [shippingTogether, setShippingTogether] = useState(false);

  // Several customers' orders: one shipment each, on a new consolidation, built in one step (#329).
  async function shipAsConsolidation(customers: number) {
    const ok = window.confirm(`Ces commandes concernent ${customers} clients. Créer un voyage par client, tous sur une même consolidation ?`);
    if (!ok) return;
    setShippingTogether(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/consolidations/from-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds: selectedOrders.map(o => o.id) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        toast.error(json.error || 'Impossible de regrouper ces commandes en un voyage', { duration: 8000 });
        return;
      }
      toast.success(`Consolidation ${json.data.reference} créée avec ${pluralFr(json.data.shipmentIds.length, 'voyage')}`);
      navigate(`/consolidations/${json.data.consolidationId}`);
    } finally {
      setShippingTogether(false);
    }
  }

  // Selection is keyed by id and otherwise persists across filter changes, which lets a stale
  // selection made under one filter silently apply under another. Prune it back to whatever's
  // still visible whenever the filtered set changes, so the displayed count and any bulk action
  // always match what's on screen.
  useEffect(() => {
    setSelected(prev => {
      const visible = new Set(filteredIds);
      const next = new Set<string>();
      let changed = false;
      prev.forEach(id => {
        if (visible.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [filteredIds]);

  const toggleOne = (orderId: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId); else next.add(orderId);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(prev => {
      const next = new Set(prev);
      if (allSelected) {
        filteredIds.forEach(idv => next.delete(idv));
      } else {
        filteredIds.forEach(idv => next.add(idv));
      }
      return next;
    });
  };

  const clearSelection = () => setSelected(new Set());

  const handleBulkArchive = async () => {
    if (selectedInView.length === 0) return;
    setBulkArchiving(true);
    try {
      const ids = selectedInView;
      const res = await fetch(`${API_URL}/api/v1/orders/bulk-archive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de l’archivage groupé', { duration: 8000 });
        return;
      }
      const results: Array<{ id: string; success: boolean; error: string | null }> = json.data?.results ?? [];
      const ok = results.filter(r => r.success);
      const failed = results.filter(r => !r.success);
      if (failed.length === 0) {
        toast.success(`${pluralFr(ok.length, 'commande')} archivée${ok.length > 1 ? 's' : ''}`);
      } else {
        const reason = failed[0]?.error ?? 'bloquée';
        toast.warning(`${ok.length} archivée${ok.length > 1 ? 's' : ''}, ${failed.length} ignorée${failed.length > 1 ? 's' : ''}. Ex. : ${reason}`, { duration: 9000 });
      }
      clearSelection();
      setRefreshKey(k => k + 1);
    } catch {
      toast.error('Échec de l’archivage groupé');
    } finally {
      setBulkArchiving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedInView.length === 0) return;
    setBulkDeleting(true);
    try {
      const ids = selectedInView;
      const res = await fetch(`${API_URL}/api/v1/orders/bulk-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de la suppression groupée', { duration: 8000 });
        return;
      }
      const results: Array<{ id: string; success: boolean; error: string | null }> = json.data?.results ?? [];
      const ok = results.filter(r => r.success);
      const failed = results.filter(r => !r.success);
      if (failed.length === 0) {
        toast.success(`${pluralFr(ok.length, 'commande')} supprimée${ok.length > 1 ? 's' : ''}`);
      } else {
        const reason = failed[0]?.error ?? 'bloquée';
        toast.warning(`${ok.length} supprimée${ok.length > 1 ? 's' : ''}, ${failed.length} ignorée${failed.length > 1 ? 's' : ''}. Ex. : ${reason}`, { duration: 9000 });
      }
      clearSelection();
      setRefreshKey(k => k + 1);
    } catch {
      toast.error('Échec de la suppression groupée');
    } finally {
      setBulkDeleting(false);
      setConfirmBulkDelete(false);
    }
  };

  const handleShipClick = (o: Order) => {
    if (o.serviceLevel?.toUpperCase() === 'FTL') {
      navigate(`/shipments/create?${buildShipQueryString(o)}`);
      return;
    }
    // LTL: offer to consolidate onto an existing open shipment first.
    setShipOrder(o);
    setSelectedShipmentId('');
    setEligibleShipmentSearch('');
    setEligibleShipmentsLoading(true);
    fetch(`${API_URL}/api/v1/orders/${o.id}/eligible-shipments`)
      .then(res => res.json())
      .then(json => setEligibleShipments(json.data || []))
      .catch(() => setEligibleShipments([]))
      .finally(() => setEligibleShipmentsLoading(false));
  };

  const handleAssignToShipment = async () => {
    if (!shipOrder || !selectedShipmentId) return;
    setAssigningToShipment(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/shipments/${selectedShipmentId}/add-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds: [shipOrder.id] }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Impossible d’ajouter la commande au voyage', { duration: 8000 });
        return;
      }
      const errors: string[] = json.data?.errors || [];
      if (errors.length > 0) {
        toast.warning(json.data.message, { duration: 9000 });
      } else {
        toast.success(json.data.message || 'Commande ajoutée au voyage');
      }
      setShipOrder(null);
      setRefreshKey(k => k + 1);
    } catch {
      toast.error('Impossible d’ajouter la commande au voyage');
    } finally {
      setAssigningToShipment(false);
    }
  };

  const filteredEligibleShipments = eligibleShipmentSearch.trim()
    ? eligibleShipments.filter((s: any) => {
        const q = eligibleShipmentSearch.toLowerCase();
        const reference = (s.reference || s.id || '').toLowerCase();
        const destLabel = s.destination ? `${s.destination.city}, ${s.destination.state || ''}`.toLowerCase() : '';
        return reference.includes(q) || destLabel.includes(q);
      })
    : eligibleShipments;

  const handleApprove = async (o: Order) => {
    setApprovingId(o.id);
    try {
      const res = await fetch(`${API_URL}/api/v1/orders/${o.id}/approve`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Échec de l’approbation de la commande', { duration: 8000 });
        return;
      }
      toast.success(`${o.orderNumber || 'Commande'} approuvée`);
      setRefreshKey(k => k + 1);
    } catch {
      toast.error('Échec de l’approbation de la commande');
    } finally {
      setApprovingId(null);
    }
  };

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
      <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <CircleAlert className="h-5 w-5" />
        {error}
      </div>
    );
  }

  const counts = {
    pending: orders.filter(o => o.status?.toLowerCase() === 'pending').length,
    available: orders.filter(o => o.status?.toLowerCase() === 'verified').length,
    inShipment: orders.filter(o => o.status?.toLowerCase() === 'assigned').length,
    needsAttention: orders.filter(o => o.status?.toLowerCase() === 'issue').length,
    cancelled: orders.filter(o => o.status?.toLowerCase() === 'cancelled').length,
    archived: orders.filter(o => o.status?.toLowerCase() === 'archived').length,
  };

  // Delivery status only ever exists once an order is in a shipment, so
  // these four cards are scoped to (and sum to) counts.inShipment rather
  // than the full order count.
  const inShipmentOrders = orders.filter(o => o.status?.toLowerCase() === 'assigned');
  const deliveryCounts = {
    none: inShipmentOrders.filter(o => !o.deliveryStatus).length,
    in_transit: inShipmentOrders.filter(o => o.deliveryStatus === 'in_transit').length,
    delivered: inShipmentOrders.filter(o => o.deliveryStatus === 'delivered').length,
    exception: inShipmentOrders.filter(o => o.deliveryStatus === 'exception').length,
  };

  const deliveryStats = [
    { key: 'none', label: 'En attente', value: deliveryCounts.none, icon: Clock, tone: 'bg-muted text-muted-foreground' },
    { key: 'in_transit', label: 'En transit', value: deliveryCounts.in_transit, icon: Truck, tone: 'bg-info/15 text-info' },
    { key: 'delivered', label: 'Livré', value: deliveryCounts.delivered, icon: CheckCircle2, tone: 'bg-success/15 text-success' },
    { key: 'exception', label: 'Exception', value: deliveryCounts.exception, icon: AlertTriangle, tone: 'bg-destructive/15 text-destructive' },
  ];

  const statusOptions = [
    { value: 'all', label: 'Tous les statuts' },
    { value: 'pending', label: `${orderStatusLabel('pending')} (${counts.pending})` },
    { value: 'verified', label: `${orderStatusLabel('verified')} (${counts.available})` },
    { value: 'assigned', label: `${orderStatusLabel('assigned')} (${counts.inShipment})` },
    { value: 'issue', label: `${orderStatusLabel('issue')} (${counts.needsAttention})` },
    { value: 'cancelled', label: `${orderStatusLabel('cancelled')} (${counts.cancelled})` },
    // Lookup-only for anyone without orders:delete — the Unarchive action
    // itself stays gated to admins on the order detail page, so selecting
    // this just lets ops find an order to point an admin at.
    { value: 'archived', label: `${orderStatusLabel('archived')} (${counts.archived})` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Commandes"
        description={pluralFr(orders.length - counts.archived, 'commande')}
        actions={<div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Upload className="h-4 w-4" />
                Importer
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => navigate('/orders/import/csv')}>
                <FileText className="h-4 w-4" />
                Importer un CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/orders/import/edi')}>
                <Upload className="h-4 w-4" />
                Importer un EDI
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {hasPermission('orders:write') && (
            <Button variant="gradient" onClick={() => navigate('/orders/create')}>
              <Plus className="h-4 w-4" />
              Nouvelle commande
            </Button>
          )}
        </div>}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {deliveryStats.map(stat => {
          const Icon = stat.icon;
          const active = deliveryFilter === stat.key;
          return (
            <Card
              key={stat.key}
              role="button"
              tabIndex={0}
              onClick={() => setDeliveryFilter(active ? 'all' : stat.key)}
              className={cn('cursor-pointer transition-colors', active && 'ring-2 ring-primary')}
            >
              <div className="p-5">
                <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', stat.tone)}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3 text-2xl font-bold tracking-tight">{stat.value}</div>
                <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground mr-1">Vues rapides</span>
          {[
            { key: 'all', label: 'Toutes' },
            { key: 'pending', label: 'En attente' },
            { key: 'verified', label: 'Vérifiées' },
            { key: 'assigned', label: 'Affectées' },
            { key: 'issue', label: 'À traiter' },
          ].map((v) => (
            <Button key={v.key} type="button" size="sm" variant={statusFilter === v.key ? 'secondary' : 'outline'} onClick={() => setStatusFilter(v.key)}>
              {v.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[280px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher par n°, client, trajet..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[190px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={modeFilter} onValueChange={setModeFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les modes</SelectItem>
              <SelectItem value="ftl">FTL</SelectItem>
              <SelectItem value="ltl">LTL</SelectItem>
            </SelectContent>
          </Select>
          <Select value={customerFilter} onValueChange={setCustomerFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Tous les clients" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les clients</SelectItem>
              {customers.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Separator />

        {selectedInView.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-3 md:px-6">
            <span className="text-sm font-medium">{pluralFr(selectedInView.length, 'commande sélectionnée', 'commandes sélectionnées')}</span>
            <Button variant="ghost" size="sm" onClick={clearSelection}>
              <X className="h-4 w-4" />
              Effacer
            </Button>
            <div className="ml-auto flex items-center gap-2">
              {hasPermission('shipments:write') && (
                <>
                  {shipTogetherBlocker && selectedOrders.length > 1 && (
                    <span className="text-xs text-muted-foreground">{shipTogetherBlocker}</span>
                  )}
                  {!shipTogetherBlocker && shipTogetherPlan.kind === 'consolidation' && (
                    <span className="text-xs text-muted-foreground">
                      {shipTogetherPlan.customers} clients : un voyage par client, sur une même consolidation
                    </span>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={Boolean(shipTogetherBlocker) || shippingTogether}
                    title={shipTogetherBlocker ?? undefined}
                    onClick={() => (shipTogetherPlan.kind === 'consolidation'
                      ? shipAsConsolidation(shipTogetherPlan.customers)
                      : navigate(`/shipments/create?${buildShipQueryString(...selectedOrders)}`))}
                  >
                    {shippingTogether ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
                    Regrouper en voyage
                  </Button>
                </>
              )}
              {hasPermission('orders:write') && (
                <Button variant="outline" size="sm" disabled={bulkArchiving} onClick={handleBulkArchive}>
                  {bulkArchiving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
                  Archiver
                </Button>
              )}
              {hasPermission('orders:delete') && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={bulkDeleting}
                  onClick={() => setConfirmBulkDelete(true)}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                  Supprimer
                </Button>
              )}
            </div>
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  aria-label="Sélectionner toutes les commandes"
                  className="h-4 w-4 cursor-pointer accent-primary"
                  checked={allSelected}
                  ref={el => { if (el) el.indeterminate = selectedInView.length > 0 && !allSelected; }}
                  onChange={toggleAll}
                />
              </TableHead>
                <TableHead>Commande</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Trajet</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Statut livraison</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="w-[120px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(o => {
              const sNorm = o.status?.toLowerCase().replace(/[_ ]/g, '');
              return (
                <TableRow
                  key={o.id}
                  onClick={() => navigate(`/orders/${o.id}`)}
                  className={cn('cursor-pointer', selected.has(o.id) && 'bg-primary/5')}
                >
                  <TableCell onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Sélectionner ${o.orderNumber || o.id}`}
                      className="h-4 w-4 cursor-pointer accent-primary"
                      checked={selected.has(o.id)}
                      onChange={() => toggleOne(o.id)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold">{o.orderNumber || o.id}</span>
                      {openIssueOrderIds.has(o.id) && (
                        <span title="Incident ouvert">
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0 text-destructive"
                            aria-label="Incident ouvert"
                          />
                        </span>
                      )}
                    </div>
                    {o.poNumber && <div className="text-xs text-muted-foreground">N° BC {o.poNumber}</div>}
                  </TableCell>
                  <TableCell>{o.customer?.name || EMPTY_VALUE}</TableCell>
                  <TableCell>
                    <div className="text-sm">{o.origin ? `${o.origin.city}, ${o.origin.state}` : EMPTY_VALUE}</div>
                    <div className="text-xs text-muted-foreground">
                      vers {o.destination ? `${o.destination.city}, ${o.destination.state}` : EMPTY_VALUE}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-sm">{o.serviceLevel || EMPTY_VALUE}</span>
                      {o.temperatureControl && o.temperatureControl !== 'ambient' && <Badge variant="muted">Temp. contrôlée</Badge>}
                      {o.requiresHazmat && <Badge variant="warning">ADR</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="text-sm">{formatDate(o.requestedPickupDate)}</div>
                    <div className="text-xs text-muted-foreground">vers {formatDate(o.requestedDeliveryDate)}</div>
                  </TableCell>
                  <TableCell>
                    {sNorm === 'assigned' ? (
                      <Badge variant={deliveryStatusVariant(o.deliveryStatus)}>{deliveryStatusLabel(o.deliveryStatus)}</Badge>
                    ) : EMPTY_VALUE}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
                  </TableCell>
                  <TableCell onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      {sNorm === 'verified' && (
                        <Button size="sm" onClick={() => handleShipClick(o)}>
                          <Truck className="h-4 w-4" />
                          Expédier
                        </Button>
                      )}
                      {sNorm === 'pending' && hasPermission('*') && (
                        <Button size="sm" variant="outline" disabled={approvingId === o.id} onClick={() => handleApprove(o)}>
                          {approvingId === o.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          Approuver
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => navigate(`/orders/${o.id}`)}>
                            <Eye className="h-4 w-4" />
                            Voir
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/orders/${o.id}/edit`)}>
                            <Pencil className="h-4 w-4" />
                            Modifier
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/documents?orderId=${o.id}`)}>
                            <FileText className="h-4 w-4" />
                            Documents
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Bulk soft-delete confirmation (admin) */}
      <Dialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer {pluralFr(selectedInView.length, 'commande')} ?</DialogTitle>
            <DialogDescription>
              Les commandes sélectionnées seront retirées de toutes les vues. Les enregistrements sont conservés
              pour l’audit mais ne peuvent pas être restaurés depuis l’interface. C’est différent de l’archivage.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmBulkDelete(false)} disabled={bulkDeleting}>Annuler</Button>
            <Button variant="destructive" onClick={handleBulkDelete} disabled={bulkDeleting}>
              {bulkDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Supprimer {pluralFr(selectedInView.length, 'commande')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* LTL "Ship": assign to an existing shipment, or fall back to creating one */}
      <Dialog open={!!shipOrder} onOpenChange={open => { if (!open) setShipOrder(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Expédier {shipOrder?.orderNumber || 'cette commande'}</DialogTitle>
            <DialogDescription>
              Les commandes LTL peuvent être regroupées sur un voyage existant ayant la même origine et le même client.
              Seuls les voyages encore en brouillon ou prêts sont éligibles.
            </DialogDescription>
          </DialogHeader>
          {eligibleShipments.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Rechercher un voyage éligible..."
                value={eligibleShipmentSearch}
                onChange={e => setEligibleShipmentSearch(e.target.value)}
                className="pl-9"
                autoFocus
              />
            </div>
          )}
          <div className="max-h-[50vh] overflow-y-auto -mx-1 px-1">
            {eligibleShipmentsLoading ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : eligibleShipments.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Aucun voyage éligible pour cette origine et ce client pour le moment.
              </p>
            ) : filteredEligibleShipments.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Aucun voyage éligible ne correspond à « {eligibleShipmentSearch} ».
              </p>
            ) : (
              <div className="space-y-1">
                {filteredEligibleShipments.map((s: any) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/40"
                  >
                    <input
                      type="radio"
                      name="ship-target-shipment"
                      className="h-4 w-4 cursor-pointer accent-primary"
                      checked={selectedShipmentId === s.id}
                      onChange={() => setSelectedShipmentId(s.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{s.reference || s.id.slice(0, 8)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {pluralFr(s.orderShipments?.length || 0, 'commande')} &middot; vers {s.destination ? `${s.destination.city}, ${s.destination.state || ''}` : 'destination inconnue'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <DialogFooter className="sm:justify-between">
            <Button
              variant="outline"
              disabled={assigningToShipment}
              onClick={() => shipOrder && navigate(`/shipments/create?${buildShipQueryString(shipOrder)}`)}
            >
              <Plus className="h-4 w-4" />
              Créer plutôt un nouveau voyage
            </Button>
            <Button onClick={handleAssignToShipment} disabled={assigningToShipment || !selectedShipmentId}>
              {assigningToShipment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
              Affecter au voyage
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
