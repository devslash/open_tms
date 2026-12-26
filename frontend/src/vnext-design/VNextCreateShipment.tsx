import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ban,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Info,
  Loader2,
  MapPin,
  Package,
  PencilLine,
  Plus,
  Radio,
  Save,
  ShieldAlert,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';

import { API_URL } from '../api';
import { describeProFormat, checkProFormat } from '../lib/proNumberFormat';
import {
  OrderForShipment, OtherStopDetail, RouteForm, RouteStopRow, RouteStopType, RouteStops,
  applyOrders, canJoin, canSwap, fromRows, orderConflicts, orderDrops, orderPickups, setStopType, toRows, waypointsForApi,
} from '../lib/shipmentFromOrders';
import { OTHER_STOP_PURPOSES, isOtherStopPurpose, laneStopOtherPurpose } from '@open-tms/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { QuickLocationForm } from './QuickLocationForm';
import { cn } from '@/lib/utils';
import { STOP_PURPOSE_LABELS_FR, deviceStatusLabelFr } from '@/lib/fr';

export const NOTE_TAGS: {
  key: string;
  label: string;
  variant?: 'destructive' | 'info';
  dotClass: string;
  activeClass: string;
}[] = [
  { key: '', label: 'Aucun', dotClass: 'bg-muted-foreground', activeClass: 'border-primary/40 bg-card' },
  { key: 'driver', label: 'Chauffeur', dotClass: 'bg-primary', activeClass: 'border-primary bg-primary/10' },
  { key: 'behaviour', label: 'Comportement', variant: 'destructive', dotClass: 'bg-destructive', activeClass: 'border-destructive bg-destructive/10' },
  { key: 'loading', label: 'Chargement', dotClass: 'bg-success', activeClass: 'border-success bg-success/10' },
  { key: 'gps', label: 'GPS / MaLoc', variant: 'info', dotClass: 'bg-info', activeClass: 'border-info bg-info/10' },
  { key: 'issue', label: 'Incident', variant: 'destructive', dotClass: 'bg-destructive', activeClass: 'border-destructive bg-destructive/10' },
  { key: 'requirement', label: 'Exigence supplémentaire', variant: 'info', dotClass: 'bg-info', activeClass: 'border-info bg-info/10' },
];

interface ShipmentNote {
  tag: string;
  body: string;
}

// Fields a shipment-type preset's `defaults` may target. Types outside this
// set (e.g. a mode-oriented "LTL" type) aren't shown as restriction presets.
const RESTRICTION_KEYS = [
  'tempControlled', 'tempMinC', 'tempMaxC',
  'hazmat', 'unNumber', 'hazmatClass', 'packingGroup', 'properShippingName',
  'humidityControlled', 'humidityMinPct', 'humidityMaxPct',
  'requiredEquipmentType',
];

const EQUIPMENT_TYPES = [
  { key: 'dryVan', label: 'Fourgon' },
  { key: 'reefer', label: 'Frigorifique' },
  { key: 'flatbed', label: 'Plateau' },
  { key: 'tanker', label: 'Citerne' },
  { key: 'intermodal', label: 'Intermodal' },
];

// Informational only — doesn't change alerting/compliance logic, just labels
// why a device is on the shipment when there's more than one attached.
const DEVICE_PURPOSES = [
  { key: 'general', label: 'Général' },
  { key: 'cargo_condition', label: 'État de la marchandise' },
  { key: 'security', label: 'Sécurité et inviolabilité' },
  { key: 'location', label: 'Suivi de position' },
];

interface RestrictionPreset {
  id: string;
  name: string;
  color: string;
  description?: string | null;
  defaults: Record<string, any>;
}


const BLANK_ROUTE: RouteForm = {
  customerId: '', mode: '', useCustomRoute: true, originId: '', destinationId: '', pickupWaypoints: [], waypoints: [],
  pickupDate: '', deliveryDate: '', tempControlled: false, hazmat: false,
};

/** The lane's stops tagged fuel, rest, customs and the like, which become other stops on the shipment (#345). */
function laneOtherStops(detail: any): Record<string, OtherStopDetail> {
  const out: Record<string, OtherStopDetail> = {};
  for (const st of detail?.stops || []) {
    const purpose = laneStopOtherPurpose(st.purpose);
    if (purpose) out[st.locationId] = { purpose, label: '' };
  }
  return out;
}

/** A lane's intermediate stops, then any of the orders' drops the lane doesn't already visit. */
function laneWaypoints(detail: any, orders: OrderForShipment[]): string[] {
  const laneStops: string[] = (detail?.stops || []).map((st: any) => st.locationId);
  const covered = new Set([detail?.originId, detail?.destinationId, ...laneStops]);
  return [...laneStops, ...orderDrops(orders).filter(d => !covered.has(d))];
}

/**
 * A lane from the orders' origin to their last drop that supports their service level (or both),
 * preferring one whose stops cover the other drops. Null when no lane fits.
 */
async function findMatchingLane(orders: OrderForShipment[]): Promise<{ id: string } | null> {
  const origin = orders[0]?.originId;
  const drops = orderDrops(orders);
  // A lane starts at one place; orders from several origins need a custom route with pickups (#329).
  if (!origin || drops.length === 0 || orderPickups(orders).length > 1) return null;
  const params = new URLSearchParams({ originId: origin, destinationId: drops[drops.length - 1] });
  try {
    const json = await fetch(`${API_URL}/api/v1/lanes/between?${params}`).then(r => r.json());
    const level = orders[0].serviceLevel;
    const lanes: Array<{ id: string; serviceLevel: string; stopLocationIds: string[] }> = (json.data || [])
      .filter((l: { serviceLevel: string }) => l.serviceLevel === level || l.serviceLevel === 'Both');
    const middle = drops.slice(0, -1);
    return lanes.find(l => middle.every(d => l.stopLocationIds.includes(d))) ?? lanes[0] ?? null;
  } catch {
    return null;
  }
}

const STOP_TYPE_LABELS: Record<RouteStopType, string> = { pickup: 'Chargement', drop: 'Déchargement', ...STOP_PURPOSE_LABELS_FR } as Record<RouteStopType, string>;
const STOP_TYPES: RouteStopType[] = ['pickup', 'drop', ...OTHER_STOP_PURPOSES];

/**
 * The stops between origin and destination, in visiting order (#345). Each has a location and a
 * type: pickup, drop, or what an other stop is for. Only "Other" asks for a name.
 */
function RouteStopList({ rows, onChange, locations }: {
  rows: RouteStopRow[];
  onChange: (next: RouteStopRow[]) => void;
  locations: any[];
}) {
  const update = (index: number, patch: Partial<RouteStopRow>) => onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const move = (index: number, delta: -1 | 1) => {
    const j = index + delta;
    if (!canSwap(rows[Math.min(index, j)], rows[Math.max(index, j)])) return;
    const next = [...rows];
    [next[index], next[j]] = [next[j], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Dans l’ordre de visite, entre l’origine et la destination. Les chargements précèdent les déchargements ; carburant, repos, douane et les autres types d’arrêt (où rien n’est chargé ni déchargé) peuvent se placer n’importe où.
      </p>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">Aucun arrêt entre l’origine et la destination.</p>}
      {rows.map((row, idx) => (
        <div key={idx} className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-5 text-xs text-muted-foreground">{idx + 1}</span>
            <Select value={row.locationId} onValueChange={(v) => update(idx, { locationId: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir le lieu de l’arrêt..." />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l: any) => (
                  <SelectItem key={l.id} value={l.id}>{l.name} - {l.city}, {l.state}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={row.type} onValueChange={(v) => onChange(setStopType(rows, idx, v as RouteStopType))}>
              <SelectTrigger className="w-[150px] shrink-0" aria-label={`Type de l’arrêt ${idx + 1}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STOP_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>{STOP_TYPE_LABELS[t]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={!canSwap(rows[idx - 1], row)} onClick={() => move(idx, -1)} aria-label={`Monter l’arrêt ${idx + 1}`}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" disabled={!canSwap(row, rows[idx + 1])} onClick={() => move(idx, 1)} aria-label={`Descendre l’arrêt ${idx + 1}`}>
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={() => onChange(rows.filter((_, i) => i !== idx))} aria-label={`Supprimer l’arrêt ${idx + 1}`}>
              <Ban className="h-4 w-4" />
            </Button>
          </div>
          {row.type === 'other' && (
            <div className="ml-7">
              <Input
                placeholder="Nommer cet arrêt"
                maxLength={100}
                value={row.label}
                onChange={(e) => update(idx, { label: e.target.value })}
                aria-label={`Nom de l’arrêt ${idx + 1}`}
              />
            </div>
          )}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { locationId: '', type: 'drop', label: '' }])}>
        <Plus className="h-4 w-4" />
        Ajouter un arrêt
      </Button>
    </div>
  );
}

export default function VNextCreateShipment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [searchParams] = useSearchParams();
  // Orders this shipment is being created for (#328): from an order's "Create shipment", the
  // orders list's "Ship together", or added on this page. They fill the form in, but every field
  // stays editable; see lib/shipmentFromOrders. `fromOrderId` is the older single-order link.
  const initialOrderIds = useMemo(() => {
    const ids = searchParams.get('orderIds');
    if (ids) return ids.split(',').filter(Boolean);
    const legacy = searchParams.get('fromOrderId');
    return legacy ? [legacy] : [];
  }, [searchParams]);
  const [attachedOrders, setAttachedOrders] = useState<OrderForShipment[]>([]);
  const [orderCandidates, setOrderCandidates] = useState<OrderForShipment[] | null>(null);
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');

  const [customer, setCustomer] = useState('');
  const [reference, setReference] = useState('');
  const [mode, setMode] = useState('');
  const [proNumber, setProNumber] = useState('');

  const [originLocation, setOriginLocation] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [hasPickupWindow, setHasPickupWindow] = useState(false);
  const [pickupWindowStart, setPickupWindowStart] = useState('');
  const [pickupWindowEnd, setPickupWindowEnd] = useState('');

  const [destLocation, setDestLocation] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [hasDeliveryWindow, setHasDeliveryWindow] = useState(false);
  const [deliveryWindowStart, setDeliveryWindowStart] = useState('');
  const [deliveryWindowEnd, setDeliveryWindowEnd] = useState('');

  const [useCustomRoute, setUseCustomRoute] = useState(false);
  const [laneId, setLaneId] = useState('');
  const [laneDetail, setLaneDetail] = useState<any | null>(null);
  const [carrierId, setCarrierId] = useState('');
  const [cmrNumber, setCmrNumber] = useState('');
  const [tripCurrency, setTripCurrency] = useState('');
  const [travelExpenses, setTravelExpenses] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [trailerId, setTrailerId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [trailers, setTrailers] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [setAsLaneDefault, setSetAsLaneDefault] = useState(false);
  const [confirmReassign, setConfirmReassign] = useState(false);

  const [restrictionTypeId, setRestrictionTypeId] = useState('');
  const [restrictionTypes, setRestrictionTypes] = useState<RestrictionPreset[]>([]);

  const [tempControlled, setTempControlled] = useState(false);
  const [tempMinC, setTempMinC] = useState('');
  const [tempMaxC, setTempMaxC] = useState('');

  const [hazmat, setHazmat] = useState(false);
  const [unNumber, setUnNumber] = useState('');
  const [hazmatClass, setHazmatClass] = useState('');
  const [packingGroup, setPackingGroup] = useState('');
  const [properShippingName, setProperShippingName] = useState('');

  const [humidityControlled, setHumidityControlled] = useState(false);
  const [humidityMinPct, setHumidityMinPct] = useState('');
  const [humidityMaxPct, setHumidityMaxPct] = useState('');

  const [equipmentType, setEquipmentType] = useState('');

  const [notes, setNotes] = useState<ShipmentNote[]>([]);
  const [addingNote, setAddingNote] = useState(false);
  const [noteTag, setNoteTag] = useState(NOTE_TAGS[0].key);
  const [noteDraft, setNoteDraft] = useState('');

  const [devicesList, setDevicesList] = useState<any[]>([]);
  const [pendingDevices, setPendingDevices] = useState<Array<{ deviceId: string; name: string; purpose: string }>>([]);
  const [originalDeviceIds, setOriginalDeviceIds] = useState<Set<string>>(new Set());
  const [originalDevicePurpose, setOriginalDevicePurpose] = useState<Map<string, string>>(new Map());
  const [deviceSearch, setDeviceSearch] = useState('');
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [confirmStealDevice, setConfirmStealDevice] = useState<{ deviceId: string; name: string; label: string } | null>(null);

  const [customers, setCustomers] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [quickLocationFor, setQuickLocationFor] = useState<'origin' | 'destination' | null>(null);
  const [lanes, setLanes] = useState<any[]>([]);
  const [laneSearch, setLaneSearch] = useState('');
  const [laneOpen, setLaneOpen] = useState(false);
  const [carriers, setCarriers] = useState<any[]>([]);
  // The stops between origin and destination, in visiting order: pickups (#329), drops, and fuel,
  // rest, customs and similar stops (#345). The pickup and drop lists the order rules and the API
  // work with are read off it.
  const [routeStops, setRouteStops] = useState<RouteStopRow[]>([]);
  const { pickupWaypoints, waypoints, otherStops } = useMemo(() => fromRows(routeStops), [routeStops]);
  const setStopLists = (lists: RouteStops) => setRouteStops(toRows(lists));
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // The fields orders fill in, as one value, so the rules in lib/shipmentFromOrders can work on it.
  const routeForm = useMemo<RouteForm>(() => ({
    customerId: customer,
    mode,
    useCustomRoute,
    originId: originLocation,
    destinationId: destLocation,
    pickupWaypoints,
    waypoints,
    otherStops,
    laneOriginId: laneDetail?.originId ?? null,
    laneDestinationId: laneDetail?.destinationId ?? null,
    pickupDate,
    deliveryDate,
    tempControlled,
    hazmat,
  }), [customer, mode, useCustomRoute, originLocation, destLocation, pickupWaypoints, waypoints, otherStops, laneDetail, pickupDate, deliveryDate, tempControlled, hazmat]);

  const setRouteForm = (f: RouteForm) => {
    setCustomer(f.customerId);
    setMode(f.mode);
    setUseCustomRoute(f.useCustomRoute);
    setOriginLocation(f.originId);
    setDestLocation(f.destinationId);
    setStopLists({ pickupWaypoints: f.pickupWaypoints, waypoints: f.waypoints, otherStops: f.otherStops ?? {} });
    setPickupDate(f.pickupDate);
    setDeliveryDate(f.deliveryDate);
    setTempControlled(f.tempControlled);
    setHazmat(f.hazmat);
  };

  const orderProblems = useMemo(() => orderConflicts(routeForm, attachedOrders), [routeForm, attachedOrders]);

  const locationName = (locationId: string) => {
    const l = locations.find((loc: any) => loc.id === locationId);
    return l?.name ?? 'Lieu inconnu';
  };

  const assignedLaneCarrier = useMemo(
    () => laneDetail?.laneCarriers?.find((lc: any) => lc.assigned) || null,
    [laneDetail],
  );

  // "Set as default" is only meaningful once you've actually moved away from
  // the lane's existing default — if the lane has no default yet, or you're
  // still on the same carrier it's already assigned to, there's nothing to change.
  const carrierDiffersFromDefault = Boolean(assignedLaneCarrier && assignedLaneCarrier.carrierId !== carrierId);

  const filteredLanes = useMemo(() => {
    const q = laneSearch.trim().toLowerCase();
    if (!q) return lanes;
    return lanes.filter((l: any) =>
      `${l.name} ${l.originCity} ${l.destinationCity}`.toLowerCase().includes(q));
  }, [lanes, laneSearch]);

  const selectedLane = useMemo(() => lanes.find((l: any) => l.id === laneId) || null, [lanes, laneId]);

  const selectedCarrier = useMemo(() => carriers.find((c: any) => c.id === carrierId) || null, [carriers, carrierId]);

  // Pre-fill the PRO number with the newly-selected carrier's known prefix,
  // but only while the field is still empty — never overwrite a value the
  // user typed or a loaded shipment already had.
  useEffect(() => {
    if (selectedCarrier?.proNumberPrefix && proNumber.trim() === '') {
      setProNumber(selectedCarrier.proNumberPrefix);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCarrier]);

  const loadLaneDetail = async (targetLaneId: string): Promise<any | null> => {
    if (!targetLaneId) {
      setLaneDetail(null);
      return null;
    }
    try {
      const res = await fetch(`${API_URL}/api/v1/lanes/${targetLaneId}`);
      const json = await res.json();
      setLaneDetail(json.data || null);
      return json.data || null;
    } catch {
      setLaneDetail(null);
      return null;
    }
  };

  // Selecting a lane suggests its currently-assigned carrier (or clears the
  // field if the lane has none) — but only on direct selection. Loading an
  // existing shipment for edit uses the shipment's own saved carrierId instead
  // (see the edit-load effect), so this never overwrites a real saved value.
  const handleLaneSelect = async (newLaneId: string) => {
    setLaneId(newLaneId);
    setSetAsLaneDefault(false);
    setLaneOpen(false);
    setLaneSearch('');
    const detail = await loadLaneDetail(newLaneId);
    const assigned = detail?.laneCarriers?.find((lc: any) => lc.assigned);
    setCarrierId(assigned ? assigned.carrierId : '');
    setStopLists({ pickupWaypoints: [], waypoints: laneWaypoints(detail, attachedOrders), otherStops: laneOtherStops(detail) });
  };

  const handleToggleCustomRoute = (checked: boolean) => {
    setUseCustomRoute(checked);
    if (checked) {
      // Start the custom route from the lane's stops, if one was picked, rather than from blank.
      setOriginLocation(laneDetail?.originId ?? '');
      setDestLocation(laneDetail?.destinationId ?? '');
      setLaneId('');
      setLaneDetail(null);
      setSetAsLaneDefault(false);
    } else {
      setOriginLocation('');
      setDestLocation('');
      setRouteStops([]);
    }
  };

  const handleAddOrder = (order: OrderForShipment) => {
    // With no lane picked yet, an order's own origin and drops make the route.
    const base = !useCustomRoute && !laneId ? { ...routeForm, useCustomRoute: true } : routeForm;
    setAttachedOrders(prev => [...prev, order]);
    setRouteForm(applyOrders(base, [order]));
    setOrderPickerOpen(false);
    setOrderSearch('');
  };

  const handleRemoveOrder = (orderId: string) => {
    setAttachedOrders(prev => prev.filter(o => o.id !== orderId));
  };

  const openOrderPicker = (open: boolean) => {
    setOrderPickerOpen(open);
    if (!open || orderCandidates) return;
    fetch(`${API_URL}/api/v1/orders`)
      .then(r => r.json())
      .then(json => setOrderCandidates(json.data || []))
      .catch(() => setOrderCandidates([]));
  };

  const pickableOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return (orderCandidates || [])
      .filter((o: any) => o.status === 'verified' && canJoin(o, attachedOrders))
      .filter((o: any) => !customer || o.customerId === customer)
      .filter((o: any) => !q || `${o.orderNumber} ${o.customer?.name ?? ''}`.toLowerCase().includes(q))
      .slice(0, 50);
  }, [orderCandidates, attachedOrders, customer, orderSearch]);

  // Changing the lane's default carrier is a shared change (every future
  // shipment on this lane defaults to it too), so confirm before overwriting
  // an existing assignment. No confirmation needed if the lane has no
  // assigned carrier yet, or the selected carrier already is the default.
  const handleSetAsDefaultChange = (checked: boolean) => {
    if (checked && assignedLaneCarrier && assignedLaneCarrier.carrierId !== carrierId) {
      setConfirmReassign(true);
      return;
    }
    setSetAsLaneDefault(checked);
  };

  // Shipment types split into two groups: the "exclusive" group (Standard,
  // Refrigerated, Frozen, ...) is mutually exclusive — a shipment has exactly
  // one. Hazmat is orthogonal — it can combine with any exclusive type (a
  // shipment can be both Refrigerated and Hazmat), so it's rendered as an
  // independent toggle rather than part of the single-select group. A type
  // counts as "the hazmat toggle" if its defaults declare hazmat: true.
  const exclusiveTypes = useMemo(
    () =>
      restrictionTypes
        .filter(t => !t.defaults?.hazmat)
        .sort((a, b) => (a.name === 'Standard' ? -1 : b.name === 'Standard' ? 1 : 0)),
    [restrictionTypes],
  );
  const hazmatType = useMemo(
    () => restrictionTypes.find(t => t.defaults?.hazmat),
    [restrictionTypes],
  );

  // Overwrites the temp/humidity/equipment fields with an exclusive type's
  // defaults. Anything the preset doesn't mention is reset to off/empty, so
  // switching types never leaves stale values behind. Hazmat fields are
  // untouched — hazmat is independent of the exclusive type now. Fields stay
  // freely editable afterward.
  const applyExclusiveTypeDefaults = (defaults: Record<string, any>) => {
    setTempControlled(Boolean(defaults.tempControlled));
    setTempMinC(defaults.tempMinC != null ? String(defaults.tempMinC) : '');
    setTempMaxC(defaults.tempMaxC != null ? String(defaults.tempMaxC) : '');
    setHumidityControlled(false);
    setHumidityMinPct('');
    setHumidityMaxPct('');
    setEquipmentType(defaults.requiredEquipmentType ?? '');
  };

  const commitExclusiveType = (typeId: string) => {
    setRestrictionTypeId(typeId);
    const type = exclusiveTypes.find(t => t.id === typeId);
    applyExclusiveTypeDefaults(type?.defaults ?? {});
  };

  const applyPreset = (typeId: string) => {
    if (typeId === restrictionTypeId) return;
    commitExclusiveType(typeId);
  };

  // Hazmat is a simple independent toggle — no confirmation needed either
  // way: turning it off is a deliberate "not hazmat" action (nothing
  // surprising to lose), and turning it on just fills in the hazmat type's
  // own defaults (usually just the flag itself).
  const handleToggleHazmat = () => {
    if (hazmat) {
      setHazmat(false);
      setUnNumber('');
      setHazmatClass('');
      setPackingGroup('');
      setProperShippingName('');
      return;
    }
    setHazmat(true);
    const defaults = hazmatType?.defaults ?? {};
    setUnNumber(defaults.unNumber ?? '');
    setHazmatClass(defaults.hazmatClass ?? '');
    setPackingGroup(defaults.packingGroup ?? '');
    setProperShippingName(defaults.properShippingName ?? '');
  };

  const handleAddNote = () => {
    if (!noteDraft.trim()) return;
    setNotes(prev => [...prev, { tag: noteTag, body: noteDraft.trim() }]);
    setNoteDraft('');
    setNoteTag(NOTE_TAGS[0].key);
    setAddingNote(false);
  };

  const handleRemoveNote = (index: number) => {
    setNotes(prev => prev.filter((_, i) => i !== index));
  };

  const filteredDevices = useMemo(() => {
    const q = deviceSearch.trim().toLowerCase();
    const pendingIds = new Set(pendingDevices.map(d => d.deviceId));
    return devicesList.filter((d: any) => {
      if (pendingIds.has(d.id)) return false;
      if (!q) return true;
      return `${d.name} ${d.displayId || ''} ${d.model || ''}`.toLowerCase().includes(q);
    });
  }, [devicesList, deviceSearch, pendingDevices]);

  // A device's active assignment counts as "elsewhere" unless it's already
  // on the shipment currently being edited (that's not stealing, it's already correct).
  const activeAssignmentElsewhere = (device: any) => {
    const a = (device.assignments || [])[0];
    if (!a) return null;
    if (a.shipmentId && a.shipmentId === id) return null;
    return a;
  };

  const addDeviceToPending = (device: any) => {
    setPendingDevices(prev => [...prev, { deviceId: device.id, name: device.name, purpose: 'general' }]);
    setDeviceOpen(false);
    setDeviceSearch('');
  };

  const handleAddDevice = (device: any) => {
    const elsewhere = activeAssignmentElsewhere(device);
    if (elsewhere) {
      const label = elsewhere.shipment
        ? `le voyage ${elsewhere.shipment.reference}`
        : elsewhere.order
          ? `la commande ${elsewhere.order.orderNumber}`
          : 'un autre élément';
      setConfirmStealDevice({ deviceId: device.id, name: device.name, label });
      return;
    }
    addDeviceToPending(device);
  };

  const handleRemoveDevice = (deviceId: string) => {
    setPendingDevices(prev => prev.filter(d => d.deviceId !== deviceId));
  };

  const handleDevicePurposeChange = (deviceId: string, purpose: string) => {
    setPendingDevices(prev => prev.map(d => (d.deviceId === deviceId ? { ...d, purpose } : d)));
  };

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/api/v1/customers`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/locations`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/lanes`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/shipment-types`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/carriers`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/devices`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/fleet/vehicles`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/fleet/trailers`).then(r => r.json()),
      fetch(`${API_URL}/api/v1/fleet/drivers`).then(r => r.json()),
    ]).then(([cRes, lRes, laRes, stRes, carRes, devRes, vehRes, trlRes, drvRes]) => {
      setCustomers(cRes.data || []);
      setLocations(lRes.data || []);
      setLanes(laRes.data || []);
      const carrierList = carRes.data || [];
      setCarriers(carrierList);
      // The client runs his own fleet: default to his own company.
      if (!id) {
        const own = carrierList.find((c: any) => c.isOwnCompany);
        if (own) setCarrierId(prev => prev || own.id);
      }
      setDevicesList(devRes.data || []);
      setVehicles(vehRes.data || []);
      setTrailers((trlRes.data || []).filter((t: any) => !t.archived));
      setDrivers(drvRes.data || []);
      const presets: RestrictionPreset[] = (stRes.data || []).filter((t: RestrictionPreset) => {
        const keys = Object.keys(t.defaults || {});
        return keys.length === 0 || keys.some(k => RESTRICTION_KEYS.includes(k));
      });
      setRestrictionTypes(presets);
      // Default to "Standard" (or the first preset) so a shipment is never
      // left with an ambiguously-blank restriction template, without forcing
      // the user to pick one. Skipped in edit mode — the load effect below
      // populates restriction fields from the shipment's own saved values.
      if (!isEdit) {
        const exclusivePresets = presets.filter(t => !t.defaults?.hazmat);
        const standard = exclusivePresets.find(t => t.name === 'Standard') || exclusivePresets[0];
        if (standard) {
          setRestrictionTypeId(standard.id);
          applyExclusiveTypeDefaults(standard.defaults);
        }
      }
    }).catch(() => {});
  }, []);

  // Load the orders this shipment is being created for, then build the route: the matching lane
  // if there is one (its stops plus any drops it doesn't cover), otherwise a custom route through
  // the orders' drops.
  useEffect(() => {
    if (isEdit || initialOrderIds.length === 0) return;
    let cancelled = false;
    (async () => {
      const loaded = await Promise.all(initialOrderIds.map(oid =>
        fetch(`${API_URL}/api/v1/orders/${oid}`).then(r => r.json()).then(j => j.data ?? null).catch(() => null)));
      const orders = loaded.filter(Boolean) as OrderForShipment[];
      if (cancelled || orders.length === 0) return;
      setAttachedOrders(orders);

      const lane = await findMatchingLane(orders);
      const detail = lane ? await loadLaneDetail(lane.id) : null;
      if (cancelled) return;
      if (lane && detail) {
        setLaneId(lane.id);
        const assigned = detail.laneCarriers?.find((lc: any) => lc.assigned);
        setCarrierId(assigned ? assigned.carrierId : '');
        setRouteForm(applyOrders({
          ...BLANK_ROUTE, useCustomRoute: false,
          laneOriginId: detail.originId, laneDestinationId: detail.destinationId,
          waypoints: laneWaypoints(detail, []),
          otherStops: laneOtherStops(detail),
        }, orders));
      } else {
        setRouteForm(applyOrders({ ...BLANK_ROUTE, useCustomRoute: true }, orders));
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderIds]);


  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetch(`${API_URL}/api/v1/shipments/${id}`)
      .then(r => {
        if (!r.ok) throw new Error('Échec du chargement du voyage');
        return r.json();
      })
      .then(json => {
        const s = json.data;
        if (!s) return;
        setCustomer(s.customerId || '');
        setReference(s.reference || '');
        setProNumber(s.proNumber || '');
        setCmrNumber(s.cmrNumber || '');
        setTripCurrency(s.currency || '');
        setTravelExpenses(s.travelExpensesCents ? String(s.travelExpensesCents / 100) : '');
        const load = Array.isArray(s.loads) ? s.loads[0] : null;
        setVehicleId(load?.vehicleId || '');
        setTrailerId(load?.trailerId || '');
        setDriverId(load?.driverId || '');
        setMode(s.serviceLevel || '');
        setOriginLocation(s.originId || '');
        setDestLocation(s.destinationId || '');
        setPickupDate(s.pickupDate ? s.pickupDate.slice(0, 10) : '');
        setDeliveryDate(s.deliveryDate ? s.deliveryDate.slice(0, 10) : '');
        if (s.pickupWindowStart || s.pickupWindowEnd) {
          setHasPickupWindow(true);
          setPickupWindowStart(s.pickupWindowStart ? s.pickupWindowStart.slice(0, 16) : '');
          setPickupWindowEnd(s.pickupWindowEnd ? s.pickupWindowEnd.slice(0, 16) : '');
        }
        if (s.deliveryWindowStart || s.deliveryWindowEnd) {
          setHasDeliveryWindow(true);
          setDeliveryWindowStart(s.deliveryWindowStart ? s.deliveryWindowStart.slice(0, 16) : '');
          setDeliveryWindowEnd(s.deliveryWindowEnd ? s.deliveryWindowEnd.slice(0, 16) : '');
        }
        setLaneId(s.laneId || '');
        setCarrierId(s.carrierId || '');
        setUseCustomRoute(!s.laneId && Boolean(s.originId || s.destinationId));
        if (s.laneId) loadLaneDetail(s.laneId);
        setRestrictionTypeId(s.shipmentTypeId || '');
        setTempControlled(Boolean(s.tempControlled));
        setTempMinC(s.tempMinC != null ? String(s.tempMinC) : '');
        setTempMaxC(s.tempMaxC != null ? String(s.tempMaxC) : '');
        setHazmat(Boolean(s.hazmat));
        setUnNumber(s.unNumber || '');
        setHazmatClass(s.hazmatClass || '');
        setPackingGroup(s.packingGroup || '');
        setProperShippingName(s.properShippingName || '');
        setHumidityControlled(Boolean(s.humidityControlled));
        setHumidityMinPct(s.humidityMinPct != null ? String(s.humidityMinPct) : '');
        setHumidityMaxPct(s.humidityMaxPct != null ? String(s.humidityMaxPct) : '');
        setEquipmentType(s.requiredEquipmentType || '');
        // Intermediate stops (between the origin and destination stops).
        if (Array.isArray(s.stops) && s.stops.length > 2) {
          const middle = [...s.stops].sort((a: any, b: any) => a.sequenceNumber - b.sequenceNumber).slice(1, -1);
          setRouteStops(middle.map((st: any): RouteStopRow => {
            if (st.stopType === 'pickup') return { locationId: st.locationId, type: 'pickup', label: '' };
            if (st.stopType !== 'other') return { locationId: st.locationId, type: 'drop', label: '' };
            const purpose = isOtherStopPurpose(st.purpose) ? st.purpose : 'other';
            return { locationId: st.locationId, type: purpose, label: purpose === 'other' ? st.label || '' : '' };
          }));
        }
        if (Array.isArray(s.deviceAssignments)) {
          const initial = s.deviceAssignments.map((a: any) => ({
            deviceId: a.deviceId,
            name: a.device?.name || 'Appareil',
            purpose: a.purpose || 'general',
          }));
          setPendingDevices(initial);
          setOriginalDeviceIds(new Set(initial.map((d: any) => d.deviceId)));
          setOriginalDevicePurpose(new Map(initial.map((d: any) => [d.deviceId, d.purpose])));
        }
      })
      .catch(err => setSubmitError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const dateError = useMemo(() => {
    if (pickupDate && deliveryDate && deliveryDate < pickupDate) {
      return 'La date de déchargement ne peut pas précéder la date de chargement.';
    }
    if (hasPickupWindow && pickupWindowStart && pickupWindowEnd && pickupWindowEnd < pickupWindowStart) {
      return 'La fin de la fenêtre de chargement ne peut pas précéder son début.';
    }
    if (hasDeliveryWindow && deliveryWindowStart && deliveryWindowEnd && deliveryWindowEnd < deliveryWindowStart) {
      return 'La fin de la fenêtre de déchargement ne peut pas précéder son début.';
    }
    return '';
  }, [
    pickupDate, deliveryDate,
    hasPickupWindow, pickupWindowStart, pickupWindowEnd,
    hasDeliveryWindow, deliveryWindowStart, deliveryWindowEnd,
  ]);

  const restrictionError = useMemo(() => {
    if (!restrictionTypeId) {
      return 'Veuillez choisir un type de voyage.';
    }
    if (tempControlled && tempMinC !== '' && tempMaxC !== '' && Number(tempMinC) > Number(tempMaxC)) {
      return 'La température minimale ne peut pas dépasser la température maximale.';
    }
    if (humidityControlled && humidityMinPct !== '' && humidityMaxPct !== '' && Number(humidityMinPct) > Number(humidityMaxPct)) {
      return 'L’humidité minimale ne peut pas dépasser l’humidité maximale.';
    }
    return '';
  }, [restrictionTypeId, tempControlled, tempMinC, tempMaxC, humidityControlled, humidityMinPct, humidityMaxPct]);

  const handleSubmit = async () => {
    if (dateError || restrictionError || orderProblems.length > 0) {
      setSubmitError(dateError || restrictionError || orderProblems[0]);
      return;
    }
    setSubmitError('');
    setSubmitting(true);
    try {
      const body: any = {
        reference: reference || undefined,
        proNumber: proNumber || undefined,
        cmrNumber: cmrNumber || undefined,
        currency: tripCurrency || undefined,
        travelExpensesCents: travelExpenses ? Math.round(Number(travelExpenses) * 100) : 0,
        vehicleId: vehicleId || null,
        trailerId: trailerId || null,
        driverId: driverId || null,
        serviceLevel: mode || undefined,
        customerId: customer || undefined,
        originId: useCustomRoute ? (originLocation || undefined) : undefined,
        destinationId: useCustomRoute ? (destLocation || undefined) : undefined,
        laneId: !useCustomRoute ? (laneId || undefined) : undefined,
        carrierId: carrierId || undefined,
        shipmentTypeId: restrictionTypeId || undefined,
        pickupDate: pickupDate || undefined,
        deliveryDate: deliveryDate || undefined,
        pickupWindowStart: hasPickupWindow && pickupWindowStart ? pickupWindowStart : undefined,
        pickupWindowEnd: hasPickupWindow && pickupWindowEnd ? pickupWindowEnd : undefined,
        deliveryWindowStart: hasDeliveryWindow && deliveryWindowStart ? deliveryWindowStart : undefined,
        deliveryWindowEnd: hasDeliveryWindow && deliveryWindowEnd ? deliveryWindowEnd : undefined,
        tempControlled,
        tempMinC: tempControlled && tempMinC !== '' ? Number(tempMinC) : null,
        tempMaxC: tempControlled && tempMaxC !== '' ? Number(tempMaxC) : null,
        humidityControlled,
        humidityMinPct: humidityControlled && humidityMinPct !== '' ? Number(humidityMinPct) : null,
        humidityMaxPct: humidityControlled && humidityMaxPct !== '' ? Number(humidityMaxPct) : null,
        hazmat,
        unNumber: hazmat && unNumber ? unNumber : null,
        hazmatClass: hazmat && hazmatClass ? hazmatClass : null,
        packingGroup: hazmat && packingGroup ? packingGroup : null,
        properShippingName: hazmat && properShippingName ? properShippingName : null,
        requiredEquipmentType: equipmentType || null,
      };
      body.waypoints = waypointsForApi(waypoints, otherStops);
      body.pickupWaypoints = useCustomRoute ? waypointsForApi(pickupWaypoints, otherStops) : [];
      if (!isEdit) body.status = 'draft';
      const url = isEdit ? `${API_URL}/api/v1/shipments/${id}` : `${API_URL}/api/v1/shipments`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      if (!res.ok || json.error) throw new Error(json.error || 'Échec de l’enregistrement du voyage');
      const newId = json.data?.id ?? id;
      const ref = json.data?.reference || newId?.slice(0, 8);

      if (notes.length > 0 && newId) {
        const results = await Promise.allSettled(notes.map(async n => {
          const noteRes = await fetch(`${API_URL}/api/v1/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entityType: 'shipment', entityId: newId, body: n.body, tag: n.tag || undefined }),
          });
          if (!noteRes.ok) throw new Error(`HTTP ${noteRes.status}`);
        }));
        const failed = results.filter(r => r.status === 'rejected').length;
        if (failed > 0) {
          toast.error(`Voyage enregistré, mais ${failed} note${failed > 1 ? 's' : ''} n’${failed > 1 ? 'ont' : 'a'} pas pu être enregistrée${failed > 1 ? 's' : ''}.`);
        }
      }

      if (newId) {
        // Only touch devices whose desired state actually changed — re-running
        // assign for an unchanged device would needlessly churn its assignment history.
        const toAssign = pendingDevices.filter(d =>
          !originalDeviceIds.has(d.deviceId) || originalDevicePurpose.get(d.deviceId) !== d.purpose);
        const toUnassign = [...originalDeviceIds].filter(devId => !pendingDevices.some(d => d.deviceId === devId));
        const results = await Promise.allSettled([
          ...toAssign.map(d => fetch(`${API_URL}/api/v1/devices/${d.deviceId}/assign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ shipmentId: newId, purpose: d.purpose }),
          }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); })),
          ...toUnassign.map(devId => fetch(`${API_URL}/api/v1/devices/${devId}/assign`, { method: 'DELETE' })
            .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); })),
        ]);
        const failed = results.filter(r => r.status === 'rejected').length;
        if (failed > 0) {
          toast.error(`Voyage enregistré, mais ${failed} modification${failed > 1 ? 's' : ''} d’appareil en échec.`);
        }
      }

      if (!useCustomRoute && setAsLaneDefault && laneId && carrierId) {
        try {
          const alreadyLinked = laneDetail?.laneCarriers?.some((lc: any) => lc.carrierId === carrierId);
          if (!alreadyLinked) {
            await fetch(`${API_URL}/api/v1/lanes/${laneId}/carriers`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ carrierId }),
            });
          }
          const assignRes = await fetch(`${API_URL}/api/v1/lanes/${laneId}/carriers/${carrierId}/assign`, { method: 'POST' });
          const assignJson = await assignRes.json().catch(() => ({}));
          if (!assignRes.ok || assignJson.error) throw new Error(assignJson.error || 'Échec de la définition du transporteur par défaut');
        } catch (err: any) {
          toast.error(`Voyage enregistré, mais le transporteur par défaut de la ligne n’a pas pu être défini : ${err.message}`);
        }
      }

      if (isEdit) {
        toast.success(`Voyage ${ref} mis à jour`);
        navigate(`/shipments/${id}`);
      } else if (attachedOrders.length > 0 && newId) {
        const addRes = await fetch(`${API_URL}/api/v1/shipments/${newId}/add-orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderIds: attachedOrders.map(o => o.id) }),
        });
        const addJson = await addRes.json().catch(() => ({}));
        const linkErrors: string[] = addJson.data?.errors || [];
        if (!addRes.ok || addJson.error || linkErrors.length > 0) {
          toast.error(`Voyage ${ref} créé, mais toutes les commandes n’ont pas pu être rattachées : ${addJson.error || linkErrors.join('; ') || 'erreur inconnue'}. Utilisez « Ajouter une commande » sur le voyage.`, { duration: 9000 });
        } else {
          toast.success(`Voyage ${ref} créé avec ${attachedOrders.length} commande${attachedOrders.length > 1 ? 's' : ''}`);
        }
        navigate(`/shipments/${newId}`);
      } else {
        toast.success(`Voyage ${ref} créé`, {
          action: { label: 'Voir', onClick: () => navigate(`/shipments/${newId}`) },
        });
        navigate('/shipments');
      }
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/shipments" className="hover:text-foreground">
          <ArrowLeft className="inline h-4 w-4" /> Voyages
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{isEdit ? 'Modifier le voyage' : 'Nouveau voyage'}</span>
      </div>

      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {isEdit ? 'Modifier le voyage' : 'Nouveau voyage'}
        </h1>
      </div>

      {!isEdit && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4 text-primary" />
              Commandes
              {attachedOrders.length > 0 && <span className="text-sm font-normal text-muted-foreground">({attachedOrders.length})</span>}
            </CardTitle>
            <Popover open={orderPickerOpen} onOpenChange={openOrderPicker}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  <Plus className="h-4 w-4" />
                  Ajouter une commande
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[420px] p-1" align="end">
                <Input
                  autoFocus
                  placeholder="Rechercher des commandes disponibles..."
                  value={orderSearch}
                  onChange={e => setOrderSearch(e.target.value)}
                  className="mb-1"
                />
                <div className="max-h-64 overflow-y-auto">
                  {orderCandidates === null ? (
                    <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Chargement des commandes…
                    </div>
                  ) : pickableOrders.length === 0 ? (
                    <div className="px-2 py-1.5 text-sm text-muted-foreground">
                      Aucune commande disponible ne peut être rattachée à ce voyage.
                    </div>
                  ) : (
                    pickableOrders.map((o: any) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => handleAddOrder(o)}
                        className="flex w-full flex-col items-start rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent/15"
                      >
                        <span className="font-medium">{o.orderNumber} <span className="font-normal text-muted-foreground">{o.customer?.name}</span></span>
                        <span className="text-xs text-muted-foreground">
                          {o.serviceLevel} · {o.destinationId ? locationName(o.destinationId) : 'Sans destination'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </CardHeader>
          <CardContent className="space-y-3">
            {attachedOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucune commande rattachée. Ajoutez des commandes pour pré-remplir le voyage ; tout reste modifiable.
              </p>
            ) : (
              <div className="space-y-1">
                {attachedOrders.map(o => (
                  <div key={o.id} className="flex items-center gap-2 rounded-md px-2 py-2 -mx-2 hover:bg-muted/40">
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{o.orderNumber}</span>
                        <Badge variant="muted">{o.serviceLevel}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {o.originId ? locationName(o.originId) : '-'} → {o.destinationId ? locationName(o.destinationId) : '-'}
                      </div>
                    </div>
                    <Button type="button" variant="ghost" size="icon" onClick={() => handleRemoveOrder(o.id)} aria-label={`Retirer ${o.orderNumber}`}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {orderProblems.length > 0 && (
              <div className="space-y-1 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {orderProblems.map(problem => (
                  <div key={problem} className="flex items-start gap-2">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    {problem}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            Informations générales
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Client</Label>
            <Select value={customer} onValueChange={setCustomer}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un client..." />
              </SelectTrigger>
              <SelectContent>
                {customers.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Référence</Label>
            <Input
              type="text"
              placeholder="Généré automatiquement si vide"
              value={reference}
              onChange={e => setReference(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Mode</Label>
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un mode..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FTL">FTL</SelectItem>
                <SelectItem value="LTL">LTL</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Numéro PRO</Label>
            <Input
              type="text"
              placeholder="Saisir le numéro PRO"
              value={proNumber}
              onChange={e => setProNumber(e.target.value)}
            />
            {selectedCarrier && describeProFormat(selectedCarrier) && (
              <p className="text-xs text-muted-foreground">{describeProFormat(selectedCarrier)}</p>
            )}
            {selectedCarrier && checkProFormat(proNumber, selectedCarrier) && (
              <p className="text-xs text-warning">{checkProFormat(proNumber, selectedCarrier)}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label>N° CMR</Label>
            <Input
              type="text"
              value={cmrNumber}
              onChange={e => setCmrNumber(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Devise du voyage</Label>
            <Select value={tripCurrency || 'auto'} onValueChange={v => setTripCurrency(v === 'auto' ? '' : v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Selon le trajet (Europe = EUR, Maroc = MAD)</SelectItem>
                <SelectItem value="MAD">MAD (dirham)</SelectItem>
                <SelectItem value="EUR">EUR (euro)</SelectItem>
                <SelectItem value="USD">USD (dollar)</SelectItem>
                <SelectItem value="XOF">XOF (franc CFA)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Frais de déplacement</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder="0,00"
              value={travelExpenses}
              onChange={e => setTravelExpenses(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Camion</Label>
            <Select value={vehicleId || 'none'} onValueChange={v => setVehicleId(v === 'none' ? '' : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Aucun camion" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Aucun</SelectItem>
                {vehicles.map((v: any) => (
                  <SelectItem key={v.id} value={v.id}>{v.plate} ({v.type})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Remorque</Label>
            <Select value={trailerId || 'none'} onValueChange={v => setTrailerId(v === 'none' ? '' : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Aucune remorque" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Aucune</SelectItem>
                {trailers.map((t: any) => (
                  <SelectItem key={t.id} value={t.id}>{t.plate}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Chauffeur</Label>
            <Select value={driverId || 'none'} onValueChange={v => setDriverId(v === 'none' ? '' : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Aucun chauffeur" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Aucun</SelectItem>
                {drivers.map((d: any) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Ligne
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={useCustomRoute}
              onChange={e => handleToggleCustomRoute(e.target.checked)}
              className="h-4 w-4 rounded border border-input bg-background accent-primary"
            />
            Utiliser un trajet personnalisé au lieu d’une ligne
          </label>

          {useCustomRoute ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>Origine</Label>
                  <button type="button" onClick={() => setQuickLocationFor('origin')} className="text-xs font-medium text-primary hover:underline">Saisir un nouveau lieu</button>
                </div>
                <Select value={originLocation} onValueChange={setOriginLocation}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choisir l’origine..." />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l: any) => (
                      <SelectItem key={l.id} value={l.id}>{l.name} - {l.city}, {l.state}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
            <Label>Destination</Label>
            <button type="button" onClick={() => setQuickLocationFor('destination')} className="text-xs font-medium text-primary hover:underline">Saisir un nouveau lieu</button>
          </div>
            <Select value={destLocation} onValueChange={setDestLocation}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir la destination..." />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l: any) => (
                      <SelectItem key={l.id} value={l.id}>{l.name} - {l.city}, {l.state}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {quickLocationFor && (
                <QuickLocationForm
                  target={quickLocationFor}
                  onCancel={() => setQuickLocationFor(null)}
                  onCreated={(location: any) => {
                    setLocations(prev => (prev.some((l: any) => l.id === location.id) ? prev : [...prev, location]));
                    if (quickLocationFor === 'origin') setOriginLocation(location.id);
                    else setDestLocation(location.id);
                    setQuickLocationFor(null);
                  }}
                />
              )}
              <div className="space-y-2 md:col-span-2">
            <Label>Transporteur</Label>
            <Select value={carrierId} onValueChange={setCarrierId}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un transporteur..." />
                  </SelectTrigger>
                  <SelectContent>
                    {carriers.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Ligne</Label>
                <Popover open={laneOpen} onOpenChange={setLaneOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                    >
                      <span className={cn('line-clamp-1', !selectedLane && 'text-muted-foreground')}>
                        {selectedLane
                          ? `${selectedLane.name} (${selectedLane.originCity} → ${selectedLane.destinationCity})`
                          : 'Choisir une ligne...'}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[420px] p-1" align="start">
                    <Input
                      autoFocus
                      placeholder="Rechercher une ligne par nom ou ville..."
                      value={laneSearch}
                      onChange={e => setLaneSearch(e.target.value)}
                      className="mb-1"
                    />
                    <div className="max-h-64 overflow-y-auto">
                      {filteredLanes.length === 0 ? (
                        <div className="px-2 py-1.5 text-sm text-muted-foreground">
                          Aucune ligne ne correspond à « {laneSearch} »
                        </div>
                      ) : (
                        filteredLanes.map((l: any) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => handleLaneSelect(l.id)}
                            className={cn(
                              'flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent/15',
                              laneId === l.id && 'bg-accent/10 font-medium',
                            )}
                          >
                            {l.name} ({l.originCity} → {l.destinationCity})
                          </button>
                        ))
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              {laneDetail && (
                <div className="space-y-1 text-sm">
                  <Label>Arrêts</Label>
                  <ol className="space-y-1 text-muted-foreground">
                    {[laneDetail.originId, ...waypoints, laneDetail.destinationId].map((locId: string, idx: number) => (
                      <li key={`${locId}-${idx}`} className="flex items-center gap-2">
                        <span className="w-5 text-xs">{idx + 1}</span>
                        {locationName(locId)}
                        {otherStops[locId] && (
                          <Badge variant="muted">{otherStops[locId].label.trim() || STOP_PURPOSE_LABELS_FR[otherStops[locId].purpose] || 'Arrêt'}</Badge>
                        )}
                      </li>
                    ))}
                  </ol>
                  {laneWaypoints(laneDetail, []).length < waypoints.length && (
                    <p className="text-xs text-warning">
                      Certains déchargements des commandes ne figurent pas sur cette ligne ; ils sont ajoutés comme arrêts supplémentaires, mais l’itinéraire prévu de la ligne ne passera pas par eux. Utilisez un trajet personnalisé pour planifier un itinéraire qui les dessert.
                    </p>
                  )}
                </div>
              )}

              {laneId && (
                <div className="space-y-3 rounded-md border border-border p-4">
                  {assignedLaneCarrier && (
                    <div className="flex items-center gap-2 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-sm text-info">
                      <Info className="h-4 w-4 shrink-0" />
                      Le transporteur affecté à cette ligne est {assignedLaneCarrier.carrier?.name}.
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Transporteur</Label>
                    <Select
                      value={carrierId}
                      onValueChange={v => { setCarrierId(v); setSetAsLaneDefault(false); }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choisir un transporteur..." />
                      </SelectTrigger>
                      <SelectContent>
                        {carriers.map((c: any) => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {carrierDiffersFromDefault && (
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={setAsLaneDefault}
                        onChange={e => handleSetAsDefaultChange(e.target.checked)}
                        className="h-4 w-4 rounded border border-input bg-background accent-primary"
                      />
                      Définir comme transporteur par défaut de cette ligne
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Date de chargement</Label>
              <DatePicker type="date" value={pickupDate} onChange={e => setPickupDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Date de déchargement</Label>
              <DatePicker
                type="date"
                value={deliveryDate}
                min={pickupDate || undefined}
                onChange={e => setDeliveryDate(e.target.value)}
              />
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={hasPickupWindow}
                  onChange={e => {
                    setHasPickupWindow(e.target.checked);
                    if (!e.target.checked) {
                      setPickupWindowStart('');
                      setPickupWindowEnd('');
                    }
                  }}
                  className="h-4 w-4 rounded border border-input bg-background accent-primary"
                />
                Préciser la fenêtre de chargement
              </label>
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={hasDeliveryWindow}
                  onChange={e => {
                    setHasDeliveryWindow(e.target.checked);
                    if (!e.target.checked) {
                      setDeliveryWindowStart('');
                      setDeliveryWindowEnd('');
                    }
                  }}
                  className="h-4 w-4 rounded border border-input bg-background accent-primary"
                />
                Préciser la fenêtre de déchargement
              </label>
            </div>
            {hasPickupWindow && (
              <>
                <div className="space-y-2">
                  <Label>Début fenêtre de chargement</Label>
                  <DatePicker
                    type="datetime-local"
                    value={pickupWindowStart}
                    onChange={e => setPickupWindowStart(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fin fenêtre de chargement</Label>
                  <DatePicker
                    type="datetime-local"
                    value={pickupWindowEnd}
                    min={pickupWindowStart || undefined}
                    onChange={e => setPickupWindowEnd(e.target.value)}
                  />
                </div>
              </>
            )}
            {hasDeliveryWindow && (
              <>
                <div className="space-y-2">
                  <Label>Début fenêtre de déchargement</Label>
                  <DatePicker
                    type="datetime-local"
                    value={deliveryWindowStart}
                    onChange={e => setDeliveryWindowStart(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fin fenêtre de déchargement</Label>
                  <DatePicker
                    type="datetime-local"
                    value={deliveryWindowEnd}
                    min={deliveryWindowStart || undefined}
                    onChange={e => setDeliveryWindowEnd(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {useCustomRoute && (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Arrêts <span className="text-xs font-normal text-muted-foreground">(facultatif, entre l’origine et la destination)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <RouteStopList rows={routeStops} onChange={setRouteStops} locations={locations} />
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>
                  Type de voyage <span className="text-destructive">*</span>
                </Label>
                <p className="text-xs text-muted-foreground">
                  Choisissez exactement un type de base. Les marchandises dangereuses sont indépendantes et peuvent se combiner avec chacun d’eux.
                </p>
                <div className="flex flex-wrap gap-2">
                  {exclusiveTypes.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => applyPreset(t.id)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm transition-colors',
                        restrictionTypeId === t.id ? 'bg-card' : 'border-border hover:border-primary/40 bg-transparent',
                      )}
                      style={restrictionTypeId === t.id ? { borderColor: t.color, background: `${t.color}15` } : undefined}
                      title={t.description || undefined}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                      {t.name}
                    </button>
                  ))}
                </div>
                {hazmatType && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleHazmat}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm transition-colors',
                        hazmat ? 'bg-card' : 'border-border hover:border-primary/40 bg-transparent',
                      )}
                      style={hazmat ? { borderColor: hazmatType.color, background: `${hazmatType.color}15` } : undefined}
                      title={hazmatType.description || undefined}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: hazmatType.color }} />
                      {hazmatType.name}
                    </button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>Type d’équipement</Label>
                <Select value={equipmentType} onValueChange={setEquipmentType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Aucune préférence" />
                  </SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_TYPES.map(eq => (
                      <SelectItem key={eq.key} value={eq.key}>{eq.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-4 rounded-md border border-border p-4">
              {!tempControlled && !hazmat && (
                <p className="text-sm text-muted-foreground">
                  Aucune restriction pour ce type de voyage. Choisissez un autre type ci-dessus pour ajouter des détails.
                </p>
              )}
              {tempControlled && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Temp. min (°C)</Label>
                      <Input type="number" value={tempMinC} onChange={e => setTempMinC(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Temp. max (°C)</Label>
                      <Input type="number" value={tempMaxC} onChange={e => setTempMaxC(e.target.value)} />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={humidityControlled}
                      onChange={e => {
                        setHumidityControlled(e.target.checked);
                        if (!e.target.checked) {
                          setHumidityMinPct('');
                          setHumidityMaxPct('');
                        }
                      }}
                      className="h-4 w-4 rounded border border-input bg-background accent-primary"
                    />
                    Contrôle de l’humidité
                  </label>
                  {humidityControlled && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label>Humidité min (%)</Label>
                        <Input type="number" min={0} max={100} value={humidityMinPct} onChange={e => setHumidityMinPct(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label>Humidité max (%)</Label>
                        <Input type="number" min={0} max={100} value={humidityMaxPct} onChange={e => setHumidityMaxPct(e.target.value)} />
                      </div>
                    </div>
                  )}
                </div>
              )}
              {hazmat && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Numéro UN</Label>
                    <Input placeholder="ex. UN1203" value={unNumber} onChange={e => setUnNumber(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Classe de danger</Label>
                    <Input placeholder="ex. 3" value={hazmatClass} onChange={e => setHazmatClass(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Groupe d’emballage</Label>
                    <Select value={packingGroup} onValueChange={setPackingGroup}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choisir..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="I">I</SelectItem>
                        <SelectItem value="II">II</SelectItem>
                        <SelectItem value="III">III</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Désignation officielle</Label>
                    <Input value={properShippingName} onChange={e => setProperShippingName(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-primary" />
            Appareils de suivi
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {pendingDevices.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucun appareil de suivi attaché.</p>
          )}
          {pendingDevices.length > 0 && (
            <div className="space-y-2">
              {pendingDevices.map(d => (
                <div key={d.deviceId} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
                  <p className="min-w-0 truncate text-sm font-medium">{d.name}</p>
                  <div className="flex items-center gap-2">
                    <Select value={d.purpose} onValueChange={v => handleDevicePurposeChange(d.deviceId, v)}>
                      <SelectTrigger className="w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DEVICE_PURPOSES.map(p => (
                          <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <button
                      type="button"
                      onClick={() => handleRemoveDevice(d.deviceId)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Retirer l’appareil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Popover open={deviceOpen} onOpenChange={setDeviceOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline">
                <Plus className="h-4 w-4" />
                Ajouter un appareil
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[380px] p-1" align="start">
              <Input
                autoFocus
                placeholder="Rechercher un appareil par nom ou modèle..."
                value={deviceSearch}
                onChange={e => setDeviceSearch(e.target.value)}
                className="mb-1"
              />
              <div className="max-h-64 overflow-y-auto">
                {filteredDevices.length === 0 ? (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                    {devicesList.length === 0 ? 'Aucun appareil enregistré.' : 'Aucun appareil ne correspond.'}
                  </div>
                ) : (
                  filteredDevices.map((d: any) => {
                    const elsewhere = activeAssignmentElsewhere(d);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleAddDevice(d)}
                        className="flex w-full flex-col items-start gap-0.5 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent/15"
                      >
                        <span className="font-medium">{d.name}{d.displayId ? ` (${d.displayId})` : ''}</span>
                        <span className="text-xs text-muted-foreground">
                          {[d.model, d.status ? deviceStatusLabelFr(d.status) : null, d.batteryLevel != null ? `${d.batteryLevel} % de batterie` : null]
                            .filter(Boolean).join(' · ')}
                          {elsewhere && (
                            <span className="text-warning">
                              {' '}· Actuellement sur {elsewhere.shipment ? elsewhere.shipment.reference : elsewhere.order?.orderNumber}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </PopoverContent>
          </Popover>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-primary" />
            Notes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {notes.length === 0 && !addingNote && (
            <p className="text-sm text-muted-foreground">
              Aucune note ajoutée pour le moment.
            </p>
          )}
          {notes.length > 0 && (
            <div className="space-y-2">
              {notes.map((n, i) => {
                const tagDef = NOTE_TAGS.find(t => t.key === n.tag);
                return (
                  <div key={i} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                    <div className="space-y-1">
                      {tagDef?.key && <Badge variant={tagDef.variant}>{tagDef.label}</Badge>}
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveNote(i)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Retirer la note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {addingNote ? (
            <div className="space-y-3 rounded-md border border-border p-4">
              <div className="space-y-2">
                <Label>Étiquette</Label>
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
              <div className="space-y-2">
                <Label>Note</Label>
                <textarea
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  rows={3}
                  autoFocus
                  placeholder="Saisir le détail de la note..."
                  value={noteDraft}
                  onChange={e => setNoteDraft(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setAddingNote(false); setNoteDraft(''); setNoteTag(NOTE_TAGS[0].key); }}>
                  Annuler
                </Button>
                <Button variant="gradient" onClick={handleAddNote} disabled={!noteDraft.trim()}>
                  Ajouter la note
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="outline" onClick={() => setAddingNote(true)}>
              <Plus className="h-4 w-4" />
              Ajouter une note
            </Button>
          )}
        </CardContent>
      </Card>

      {(submitError || dateError || restrictionError) && (
        <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="h-5 w-5" />
          {submitError || dateError || restrictionError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" asChild>
          <Link to={isEdit && id ? `/shipments/${id}` : '/shipments'}>Annuler</Link>
        </Button>
        <Button variant="gradient" onClick={handleSubmit} disabled={submitting || !!dateError || !!restrictionError}>
          {isEdit ? <Save className="h-4 w-4" /> : <PencilLine className="h-4 w-4" />}
          {submitting
            ? 'Enregistrement…'
            : isEdit
              ? 'Mettre à jour le voyage'
              : 'Créer le voyage'}
        </Button>
      </div>

      <Dialog open={confirmReassign} onOpenChange={setConfirmReassign}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Changer le transporteur par défaut de cette ligne ?</DialogTitle>
            <DialogDescription>
              Cette ligne est actuellement affectée à {assignedLaneCarrier?.carrier?.name || 'un autre transporteur'}.
              Définir {carriers.find(c => c.id === carrierId)?.name || 'ce transporteur'} par défaut s’appliquera
              à tous les futurs voyages de cette ligne, pas seulement à celui-ci.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmReassign(false)}>Annuler</Button>
            <Button
              variant="default"
              onClick={() => { setSetAsLaneDefault(true); setConfirmReassign(false); }}
            >
              Confirmer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmStealDevice} onOpenChange={open => !open && setConfirmStealDevice(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Réaffecter cet appareil ?</DialogTitle>
            <DialogDescription>
              {confirmStealDevice?.name} est actuellement actif sur {confirmStealDevice?.label}. Le rattacher ici
              le retirera automatiquement de là-bas — un appareil ne peut suivre qu’un seul élément à la fois.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmStealDevice(null)}>Annuler</Button>
            <Button
              variant="default"
              onClick={() => {
                const device = devicesList.find((d: any) => d.id === confirmStealDevice?.deviceId);
                if (device) addDeviceToPending(device);
                setConfirmStealDevice(null);
              }}
            >
              Confirmer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
