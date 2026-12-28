import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, Loader2, Plus, Trash2 } from 'lucide-react';

import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getVehicleIllustration } from './vehicleIllustrations';

interface Vehicle {
  id: string;
  plate: string;
  type: string;
  capacityKg: number | null;
  carrierId: string;
}

interface Driver {
  id: string;
  name: string;
  phone: string | null;
}

interface Trailer {
  id: string;
  plate: string;
  type: string;
  capacityKg: number | null;
  archived: boolean;
}

interface VehicleDocument {
  id: string;
  type: string;
  expiresAt: string;
  vehicleId: string | null;
  trailerId: string | null;
  notes: string | null;
}

interface FuelRecord {
  id: string;
  vehicleId: string;
  driverId: string | null;
  departureDate: string;
  kmStart: number;
  kmEnd: number;
  dieselLitres: string | number;
  adBlueLitres: string | number;
}

interface FuelExpense {
  id: string;
  vehicleId: string;
  date: string;
  amountCents: number;
  currency: string;
}

interface TankMovement {
  id: string;
  vehicleId: string | null;
  date: string;
  product: string;
  direction: string;
  litres: string | number;
}

interface OilChange {
  id: string;
  vehicleId: string;
  date: string;
  kmAtChange: number;
  elements: Record<string, boolean> | null;
  nextDueKm: number | null;
  nextDueDate: string | null;
  note: string | null;
}

type Tab = 'trailers' | 'documents' | 'vehicles' | 'drivers' | 'fuel' | 'maintenance';

const OIL_ELEMENTS = [
  { key: 'oilFilter', label: 'Filtre à huile' },
  { key: 'airFilter', label: 'Filtre à air' },
  { key: 'fuelFilter', label: 'Filtre gasoil' },
  { key: 'adBlueFilter', label: 'Filtre AD Blue' },
  { key: 'starter', label: 'Déclencheur' },
  { key: 'tyres', label: 'Pneus' },
];

const DOCUMENT_TYPES = [
  { value: 'carte_autorisation', label: 'Carte d’autorisation' },
  { value: 'visite_technique', label: 'Visite technique' },
  { value: 'chronotachygraphe', label: 'Certificat chronotachygraphe' },
  { value: 'assurance', label: 'Assurance' },
  { value: 'autre', label: 'Autre' },
];

const TRAILER_TYPES = ['semi', 'plateau', 'fourgon', 'citerne', 'frigo', 'porte-conteneur'];

function documentTypeLabel(type: string) {
  return DOCUMENT_TYPES.find(t => t.value === type)?.label ?? type;
}

function expiryState(iso: string): { label: string; variant: 'destructive' | 'warning' | 'success' } {
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  if (days < 0) return { label: `Expiré (${Math.abs(days)} j)`, variant: 'destructive' };
  if (days <= 30) return { label: `Bientôt (${days} j)`, variant: 'warning' };
  return { label: `Valide (${days} j)`, variant: 'success' };
}

export default function VNextFleet() {
  const [tab, setTab] = useState<Tab>('trailers');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trailers, setTrailers] = useState<Trailer[]>([]);
  const [documents, setDocuments] = useState<VehicleDocument[]>([]);
  const [fuelRecords, setFuelRecords] = useState<FuelRecord[]>([]);
  const [fuelExpenses, setFuelExpenses] = useState<FuelExpense[]>([]);
  const [tankMovements, setTankMovements] = useState<TankMovement[]>([]);
  const [oilChanges, setOilChanges] = useState<OilChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [trailerForm, setTrailerForm] = useState({ id: '', plate: '', type: 'semi', capacityKg: '' });
  const [docForm, setDocForm] = useState({ type: 'carte_autorisation', expiresAt: '', target: '', notes: '' });
  const [fuelForm, setFuelForm] = useState({ vehicleId: '', driverId: '', departureDate: '', kmStart: '', kmEnd: '', diesel: '', adBlue: '' });
  const [expenseForm, setExpenseForm] = useState({ vehicleId: '', date: '', amount: '' });
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [tankForm, setTankForm] = useState({ vehicleId: '', date: '', product: 'diesel', direction: 'in', litres: '' });
  const [oilForm, setOilForm] = useState({
    vehicleId: '', date: '', kmAtChange: '', nextDueKm: '', nextDueDate: '', note: '',
    elements: {} as Record<string, boolean>,
  });

  const load = async () => {
    setLoading(true);
    try {
      const [vRes, dRes, tRes, docRes, fuelRes, oilRes, expRes, tankRes] = await Promise.all([
        fetch(`${API_URL}/api/v1/fleet/vehicles`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/drivers`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/trailers`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/documents`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/fuel-records`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/oil-changes`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/fuel-expenses`).then(r => r.json()),
        fetch(`${API_URL}/api/v1/fleet/tank-movements`).then(r => r.json()),
      ]);
      setVehicles(vRes.data || []);
      setDrivers(dRes.data || []);
      setTrailers(tRes.data || []);
      setDocuments(docRes.data || []);
      setFuelRecords(fuelRes.data || []);
      setOilChanges(oilRes.data || []);
      setFuelExpenses(expRes.data || []);
      setTankMovements(tankRes.data || []);
      setError('');
    } catch (e: any) {
      setError(e.message || 'Échec du chargement du parc');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const vehicleName = (id: string | null) => vehicles.find(v => v.id === id)?.plate ?? '—';
  const trailerName = (id: string | null) => trailers.find(t => t.id === id)?.plate ?? '—';

  const saveTrailer = async () => {
    if (!trailerForm.plate.trim()) return;
    const payload = {
      plate: trailerForm.plate.trim(),
      type: trailerForm.type,
      capacityKg: trailerForm.capacityKg ? Number(trailerForm.capacityKg) : null,
    };
    const url = trailerForm.id
      ? `${API_URL}/api/v1/fleet/trailers/${trailerForm.id}`
      : `${API_URL}/api/v1/fleet/trailers`;
    const res = await fetch(url, {
      method: trailerForm.id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (json.error) { setError(json.error); return; }
    setTrailerForm({ id: '', plate: '', type: 'semi', capacityKg: '' });
    load();
  };

  const archiveTrailer = async (id: string) => {
    if (!confirm('Archiver cette remorque ?')) return;
    await fetch(`${API_URL}/api/v1/fleet/trailers/${id}`, { method: 'DELETE' });
    load();
  };

  const addDocument = async () => {
    if (!docForm.expiresAt || !docForm.target) return;
    const [kind, targetId] = docForm.target.split(':');
    const res = await fetch(`${API_URL}/api/v1/fleet/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: docForm.type,
        expiresAt: new Date(docForm.expiresAt).toISOString(),
        vehicleId: kind === 'vehicle' ? targetId : null,
        trailerId: kind === 'trailer' ? targetId : null,
        notes: docForm.notes || null,
      }),
    });
    const json = await res.json();
    if (json.error) { setError(json.error); return; }
    setDocForm({ type: 'carte_autorisation', expiresAt: '', target: '', notes: '' });
    load();
  };

  const deleteDocument = async (id: string) => {
    if (!confirm('Supprimer ce document ?')) return;
    await fetch(`${API_URL}/api/v1/fleet/documents/${id}`, { method: 'DELETE' });
    load();
  };

  const expiringSoon = useMemo(
    () => documents.filter(d => new Date(d.expiresAt).getTime() - Date.now() < 30 * 86400000).length,
    [documents],
  );

  const vehicleRows = useMemo(() => vehicles.map(v => {
    const fuels = fuelRecords.filter(f => f.vehicleId === v.id);
    const totalKm = fuels.reduce((s, f) => s + (f.kmEnd - f.kmStart), 0);
    const totalLitres = fuels.reduce((s, f) => s + Number(f.dieselLitres), 0);
    const avg = totalKm > 0 ? (totalLitres / totalKm) * 100 : null;
    const lastKm = fuels.reduce((m, f) => Math.max(m, f.kmEnd), 0);
    const oil = [...oilChanges]
      .filter(o => o.vehicleId === v.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    const docs = documents.filter(d => d.vehicleId === v.id);
    const now = Date.now();
    const expired = docs.filter(d => new Date(d.expiresAt).getTime() < now).length;
    const soon = docs.filter(d => {
      const t = new Date(d.expiresAt).getTime();
      return t >= now && t < now + 30 * 86400000;
    }).length;
    const oilDue = Boolean(oil?.nextDueKm && lastKm && lastKm >= oil.nextDueKm)
      || Boolean(oil?.nextDueDate && new Date(oil.nextDueDate).getTime() < now);
    const oilSoon = Boolean(oil?.nextDueKm && lastKm && oil.nextDueKm - lastKm < 2000)
      || Boolean(oil?.nextDueDate && new Date(oil.nextDueDate).getTime() < now + 30 * 86400000);
    return { v, avg, lastKm, oil, expired, soon, oilDue, oilSoon };
  }), [vehicles, fuelRecords, oilChanges, documents]);

  const averageConsumption = useMemo(() => {
    const rows = vehicleRows.filter(r => r.avg !== null);
    return rows.length > 0 ? rows.reduce((s, r) => s + (r.avg as number), 0) / rows.length : null;
  }, [vehicleRows]);

  const vehiclesNeedingOil = useMemo(
    () => vehicleRows.filter(r => r.oilDue || r.oilSoon),
    [vehicleRows],
  );

  const selectedVehicle = selectedVehicleId ? vehicleRows.find(r => r.v.id === selectedVehicleId) ?? null : null;
  const selectedFuelRecords = useMemo(
    () => fuelRecords
      .filter(f => f.vehicleId === selectedVehicleId)
      .sort((a, b) => new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime()),
    [fuelRecords, selectedVehicleId],
  );
  const selectedOilChanges = useMemo(
    () => oilChanges.filter(o => o.vehicleId === selectedVehicleId),
    [oilChanges, selectedVehicleId],
  );
  const selectedDocuments = useMemo(
    () => documents.filter(d => d.vehicleId === selectedVehicleId),
    [documents, selectedVehicleId],
  );
  const maxConsumption = Math.max(
    1,
    ...selectedFuelRecords.map(f => (f.kmEnd > f.kmStart ? (Number(f.dieselLitres) / (f.kmEnd - f.kmStart)) * 100 : 0)),
  );

  const addFuelRecord = async () => {
    if (!fuelForm.vehicleId || !fuelForm.departureDate) return;
    const res = await fetch(`${API_URL}/api/v1/fleet/fuel-records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleId: fuelForm.vehicleId,
        driverId: fuelForm.driverId || null,
        departureDate: new Date(fuelForm.departureDate).toISOString(),
        kmStart: Number(fuelForm.kmStart),
        kmEnd: Number(fuelForm.kmEnd),
        dieselLitres: Number(fuelForm.diesel),
        adBlueLitres: fuelForm.adBlue ? Number(fuelForm.adBlue) : 0,
      }),
    });
    const json = await res.json();
    if (json.error) { setError(json.error); return; }
    setFuelForm({ vehicleId: '', driverId: '', departureDate: '', kmStart: '', kmEnd: '', diesel: '', adBlue: '' });
    load();
  };

  const deleteFuelRecord = async (id: string) => {
    if (!confirm('Supprimer ce relevé carburant ?')) return;
    await fetch(`${API_URL}/api/v1/fleet/fuel-records/${id}`, { method: 'DELETE' });
    load();
  };

  const addOilChange = async () => {
    if (!oilForm.vehicleId || !oilForm.date) return;
    const res = await fetch(`${API_URL}/api/v1/fleet/oil-changes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleId: oilForm.vehicleId,
        date: new Date(oilForm.date).toISOString(),
        kmAtChange: Number(oilForm.kmAtChange),
        elements: oilForm.elements,
        nextDueKm: oilForm.nextDueKm ? Number(oilForm.nextDueKm) : null,
        nextDueDate: oilForm.nextDueDate ? new Date(oilForm.nextDueDate).toISOString() : null,
        note: oilForm.note || null,
      }),
    });
    const json = await res.json();
    if (json.error) { setError(json.error); return; }
    setOilForm({ vehicleId: '', date: '', kmAtChange: '', nextDueKm: '', nextDueDate: '', note: '', elements: {} });
    load();
  };

  const deleteOilChange = async (id: string) => {
    if (!confirm('Supprimer cette vidange ?')) return;
    await fetch(`${API_URL}/api/v1/fleet/oil-changes/${id}`, { method: 'DELETE' });
    load();
  };

  const addFuelExpense = async () => {
    if (!expenseForm.vehicleId || !expenseForm.date || !expenseForm.amount) return;
    const res = await fetch(`${API_URL}/api/v1/fleet/fuel-expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleId: expenseForm.vehicleId,
        date: new Date(expenseForm.date).toISOString(),
        amountCents: Math.round(Number(expenseForm.amount) * 100),
      }),
    });
    const json = await res.json();
    if (json.error) { setError(json.error); return; }
    setExpenseForm({ vehicleId: '', date: '', amount: '' });
    load();
  };

  const deleteFuelExpense = async (id: string) => {
    if (!confirm('Supprimer cette dépense carburant ?')) return;
    await fetch(`${API_URL}/api/v1/fleet/fuel-expenses/${id}`, { method: 'DELETE' });
    load();
  };

  const addTankMovement = async () => {
    if (!tankForm.date || !tankForm.litres) return;
    const res = await fetch(`${API_URL}/api/v1/fleet/tank-movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: new Date(tankForm.date).toISOString(),
        vehicleId: tankForm.vehicleId || null,
        product: tankForm.product,
        direction: tankForm.direction,
        litres: Number(tankForm.litres),
      }),
    });
    const json = await res.json();
    if (json.error) { setError(json.error); return; }
    setTankForm({ vehicleId: '', date: '', product: 'diesel', direction: 'in', litres: '' });
    load();
  };

  const deleteTankMovement = async (id: string) => {
    if (!confirm('Supprimer ce mouvement de cuve ?')) return;
    await fetch(`${API_URL}/api/v1/fleet/tank-movements/${id}`, { method: 'DELETE' });
    load();
  };

  const tankStock = (product: string) =>
    tankMovements
      .filter(m => m.product === product)
      .reduce((s, m) => s + (m.direction === 'in' ? 1 : -1) * Number(m.litres), 0);

  const litresPer100 = (r: FuelRecord) => {
    const km = r.kmEnd - r.kmStart;
    return km > 0 ? ((Number(r.dieselLitres) / km) * 100).toFixed(1) : '—';
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'trailers', label: `Remorques (${trailers.filter(t => !t.archived).length})` },
    { key: 'documents', label: `Documents (${documents.length})` },
    { key: 'vehicles', label: `Camions (${vehicles.length})` },
    { key: 'drivers', label: `Chauffeurs (${drivers.length})` },
    { key: 'fuel', label: `Carburant (${fuelRecords.length})` },
    { key: 'maintenance', label: `Entretien (${oilChanges.length})` },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
        <h3 className="text-lg font-medium">Chargement…</h3>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Parc</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Camions, remorques, chauffeurs et documents avec dates d’expiration.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="h-5 w-5" />
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map(t => (
          <Button
            key={t.key}
            variant={tab === t.key ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </Button>
        ))}
        {expiringSoon > 0 && (
          <Badge variant="warning" className="self-center">
            {expiringSoon} document(s) à renouveler sous 30 jours
          </Badge>
        )}
      </div>

      {tab === 'trailers' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {trailerForm.id ? 'Modifier la remorque' : 'Nouvelle remorque'}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Immatriculation</Label>
                <Input
                  value={trailerForm.plate}
                  onChange={e => setTrailerForm(f => ({ ...f, plate: e.target.value }))}
                  placeholder="AB-123-CD"
                />
              </div>
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={trailerForm.type} onValueChange={v => setTrailerForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TRAILER_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Capacité (kg)</Label>
                <Input
                  type="number"
                  value={trailerForm.capacityKg}
                  onChange={e => setTrailerForm(f => ({ ...f, capacityKg: e.target.value }))}
                />
              </div>
              <div className="flex items-end gap-2">
                <Button variant="gradient" onClick={saveTrailer}>
                  <Plus className="h-4 w-4" />
                  {trailerForm.id ? 'Enregistrer' : 'Ajouter'}
                </Button>
                {trailerForm.id && (
                  <Button variant="outline" onClick={() => setTrailerForm({ id: '', plate: '', type: 'semi', capacityKg: '' })}>
                    Annuler
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Immatriculation</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Capacité</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {trailers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      Aucune remorque enregistrée.
                    </TableCell>
                  </TableRow>
                )}
                {trailers.map(t => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <img
                          src={getVehicleIllustration(undefined, t.type, false).src}
                          alt=""
                          aria-hidden="true"
                          width={52}
                          height={24}
                          loading="lazy"
                          decoding="async"
                          className="h-6 w-14 shrink-0 object-contain"
                        />
                        <span className="font-mono text-sm font-semibold">{t.plate}</span>
                      </div>
                    </TableCell>
                    <TableCell>{t.type}</TableCell>
                    <TableCell>{t.capacityKg ? `${t.capacityKg} kg` : '—'}</TableCell>
                    <TableCell>
                      <Badge variant={t.archived ? 'muted' : 'success'}>
                        {t.archived ? 'Archivée' : 'Active'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setTrailerForm({ id: t.id, plate: t.plate, type: t.type, capacityKg: t.capacityKg ? String(t.capacityKg) : '' })}
                        >
                          Modifier
                        </Button>
                        {!t.archived && (
                          <Button variant="outline" size="sm" className="text-destructive" onClick={() => archiveTrailer(t.id)}>
                            Archiver
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ajouter un document</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-5">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={docForm.type} onValueChange={v => setDocForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Expiration</Label>
                <Input
                  type="date"
                  value={docForm.expiresAt}
                  onChange={e => setDocForm(f => ({ ...f, expiresAt: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Camion ou remorque</Label>
                <Select value={docForm.target} onValueChange={v => setDocForm(f => ({ ...f, target: v }))}>
                  <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>
                    {vehicles.map(v => (
                      <SelectItem key={v.id} value={`vehicle:${v.id}`}>Camion {v.plate}</SelectItem>
                    ))}
                    {trailers.filter(t => !t.archived).map(t => (
                      <SelectItem key={t.id} value={`trailer:${t.id}`}>Remorque {t.plate}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input
                  value={docForm.notes}
                  onChange={e => setDocForm(f => ({ ...f, notes: e.target.value }))}
                />
              </div>
              <div className="flex items-end">
                <Button variant="gradient" onClick={addDocument} disabled={!docForm.expiresAt || !docForm.target}>
                  <Plus className="h-4 w-4" />
                  Ajouter
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>Camion / Remorque</TableHead>
                  <TableHead>Expiration</TableHead>
                  <TableHead>État</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      Aucun document enregistré.
                    </TableCell>
                  </TableRow>
                )}
                {documents.map(d => {
                  const state = expiryState(d.expiresAt);
                  return (
                    <TableRow key={d.id}>
                      <TableCell>{documentTypeLabel(d.type)}</TableCell>
                      <TableCell>
                        {d.vehicleId ? `Camion ${vehicleName(d.vehicleId)}` : d.trailerId ? `Remorque ${trailerName(d.trailerId)}` : '—'}
                      </TableCell>
                      <TableCell>{new Date(d.expiresAt).toLocaleDateString('fr-FR')}</TableCell>
                      <TableCell><Badge variant={state.variant}>{state.label}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteDocument(d.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {tab === 'vehicles' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Camions', value: vehicles.length },
              { label: 'Carburant moyen', value: averageConsumption !== null ? `${averageConsumption.toFixed(1)} L/100` : '—' },
              { label: 'Vidanges à planifier', value: vehiclesNeedingOil.length },
              { label: 'Documents à renouveler', value: documents.filter(d => new Date(d.expiresAt).getTime() < Date.now() + 30 * 86400000).length },
            ].map(k => (
              <Card key={k.label}>
                <CardContent className="p-5">
                  <div className="text-2xl font-bold tracking-tight">{k.value}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{k.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Immatriculation</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Conso. moy.</TableHead>
                  <TableHead className="text-right">Dernier km</TableHead>
                  <TableHead>Dernière vidange</TableHead>
                  <TableHead>Prochaine échéance</TableHead>
                  <TableHead>Documents</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vehicles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                      Aucun camion enregistré.
                    </TableCell>
                  </TableRow>
                )}
                {vehicleRows.map(row => (
                  <TableRow key={row.v.id} className="cursor-pointer" onClick={() => setSelectedVehicleId(row.v.id)}>
                    <TableCell className="font-mono text-sm font-semibold">{row.v.plate}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <img
                          src={getVehicleIllustration(row.v.type, undefined, true).src}
                          alt=""
                          aria-hidden="true"
                          width={52}
                          height={24}
                          loading="lazy"
                          decoding="async"
                          className="h-6 w-14 shrink-0 object-contain"
                        />
                        <span>{row.v.type}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.avg !== null ? `${row.avg.toFixed(1)} L/100` : '—'}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.lastKm ? row.lastKm.toLocaleString('fr-FR') : '—'}
                    </TableCell>
                    <TableCell>
                      {row.oil
                        ? `${new Date(row.oil.date).toLocaleDateString('fr-FR')} · ${row.oil.kmAtChange.toLocaleString('fr-FR')} km`
                        : '—'}
                    </TableCell>
                    <TableCell>
                      {row.oil?.nextDueKm || row.oil?.nextDueDate ? (
                        <Badge variant={row.oilDue ? 'destructive' : row.oilSoon ? 'warning' : 'muted'}>
                          {row.oil.nextDueKm ? `${row.oil.nextDueKm.toLocaleString('fr-FR')} km` : ''}
                          {row.oil.nextDueKm && row.oil.nextDueDate ? ' · ' : ''}
                          {row.oil.nextDueDate ? new Date(row.oil.nextDueDate).toLocaleDateString('fr-FR') : ''}
                        </Badge>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      {row.expired > 0 && <Badge variant="destructive">{row.expired} expiré(s)</Badge>}
                      {row.soon > 0 && <Badge variant="warning" className="ml-1">{row.soon} bientôt</Badge>}
                      {row.expired === 0 && row.soon === 0 && <span className="text-sm text-muted-foreground">OK</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {tab === 'drivers' && (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>Téléphone</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drivers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="py-10 text-center text-sm text-muted-foreground">
                    Aucun chauffeur enregistré.
                  </TableCell>
                </TableRow>
              )}
              {drivers.map(d => (
                <TableRow key={d.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <img
                        src="/images/driver-placeholder.svg"
                        alt=""
                        aria-hidden="true"
                        width={32}
                        height={32}
                        loading="lazy"
                        decoding="async"
                        className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
                      />
                      <span>{d.name}</span>
                    </div>
                  </TableCell>
                  <TableCell>{d.phone || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {tab === 'fuel' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Nouveau relevé carburant</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Camion</Label>
                <Select value={fuelForm.vehicleId} onValueChange={v => setFuelForm(f => ({ ...f, vehicleId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>
                    {vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Chauffeur</Label>
                <Select value={fuelForm.driverId || 'none'} onValueChange={v => setFuelForm(f => ({ ...f, driverId: v === 'none' ? '' : v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucun</SelectItem>
                    {drivers.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date de départ</Label>
                <Input type="date" value={fuelForm.departureDate} onChange={e => setFuelForm(f => ({ ...f, departureDate: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Km départ</Label>
                <Input type="number" value={fuelForm.kmStart} onChange={e => setFuelForm(f => ({ ...f, kmStart: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Km retour</Label>
                <Input type="number" value={fuelForm.kmEnd} onChange={e => setFuelForm(f => ({ ...f, kmEnd: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Gasoil (L)</Label>
                <Input type="number" step="0.01" value={fuelForm.diesel} onChange={e => setFuelForm(f => ({ ...f, diesel: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>AD Blue (L)</Label>
                <Input type="number" step="0.01" value={fuelForm.adBlue} onChange={e => setFuelForm(f => ({ ...f, adBlue: e.target.value }))} />
              </div>
              <div className="flex items-end">
                <Button variant="gradient" onClick={addFuelRecord} disabled={!fuelForm.vehicleId || !fuelForm.departureDate || !fuelForm.kmStart || !fuelForm.kmEnd || !fuelForm.diesel}>
                  <Plus className="h-4 w-4" />
                  Ajouter
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Camion</TableHead>
                  <TableHead>Km</TableHead>
                  <TableHead>Gasoil</TableHead>
                  <TableHead>L/100 km</TableHead>
                  <TableHead>AD Blue</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {fuelRecords.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                      Aucun relevé carburant.
                    </TableCell>
                  </TableRow>
                )}
                {fuelRecords.map(r => (
                  <TableRow key={r.id}>
                    <TableCell>{new Date(r.departureDate).toLocaleDateString('fr-FR')}</TableCell>
                    <TableCell className="font-mono text-sm">{vehicleName(r.vehicleId)}</TableCell>
                    <TableCell>{r.kmStart} → {r.kmEnd} ({r.kmEnd - r.kmStart} km)</TableCell>
                    <TableCell>{Number(r.dieselLitres).toLocaleString('fr-FR')} L</TableCell>
                    <TableCell className="font-semibold">{litresPer100(r)}</TableCell>
                    <TableCell>{Number(r.adBlueLitres).toLocaleString('fr-FR')} L</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteFuelRecord(r.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Dépenses carburant</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Camion</Label>
                <Select value={expenseForm.vehicleId} onValueChange={v => setExpenseForm(f => ({ ...f, vehicleId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>
                    {vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input type="date" value={expenseForm.date} onChange={e => setExpenseForm(f => ({ ...f, date: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Montant</Label>
                <Input type="number" step="0.01" min="0" value={expenseForm.amount} onChange={e => setExpenseForm(f => ({ ...f, amount: e.target.value }))} />
              </div>
              <div className="flex items-end">
                <Button variant="gradient" onClick={addFuelExpense} disabled={!expenseForm.vehicleId || !expenseForm.date || !expenseForm.amount}>
                  <Plus className="h-4 w-4" />
                  Ajouter
                </Button>
              </div>
            </CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Camion</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {fuelExpenses.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">Aucune dépense carburant.</TableCell>
                  </TableRow>
                )}
                {fuelExpenses.map(e => (
                  <TableRow key={e.id}>
                    <TableCell>{new Date(e.date).toLocaleDateString('fr-FR')}</TableCell>
                    <TableCell className="font-mono text-sm">{vehicleName(e.vehicleId)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {(e.amountCents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {e.currency}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteFuelExpense(e.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Cuve</CardTitle>
              <div className="flex gap-2 text-sm">
                <Badge variant="secondary">Gasoil : {tankStock('diesel').toLocaleString('fr-FR')} L</Badge>
                <Badge variant="info">AD Blue : {tankStock('adblue').toLocaleString('fr-FR')} L</Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-6">
              <div className="space-y-2">
                <Label>Date</Label>
                <Input type="date" value={tankForm.date} onChange={e => setTankForm(f => ({ ...f, date: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Produit</Label>
                <Select value={tankForm.product} onValueChange={v => setTankForm(f => ({ ...f, product: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="diesel">Gasoil</SelectItem>
                    <SelectItem value="adblue">AD Blue</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Sens</Label>
                <Select value={tankForm.direction} onValueChange={v => setTankForm(f => ({ ...f, direction: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in">Entrée</SelectItem>
                    <SelectItem value="out">Sortie</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Litres</Label>
                <Input type="number" step="0.01" min="0" value={tankForm.litres} onChange={e => setTankForm(f => ({ ...f, litres: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Camion (facultatif)</Label>
                <Select value={tankForm.vehicleId || 'none'} onValueChange={v => setTankForm(f => ({ ...f, vehicleId: v === 'none' ? '' : v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucun</SelectItem>
                    {vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <Button variant="gradient" onClick={addTankMovement} disabled={!tankForm.date || !tankForm.litres}>
                  <Plus className="h-4 w-4" />
                  Ajouter
                </Button>
              </div>
            </CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Produit</TableHead>
                  <TableHead>Sens</TableHead>
                  <TableHead className="text-right">Litres</TableHead>
                  <TableHead>Camion</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {tankMovements.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">Aucun mouvement de cuve.</TableCell>
                  </TableRow>
                )}
                {tankMovements.map(m => (
                  <TableRow key={m.id}>
                    <TableCell>{new Date(m.date).toLocaleDateString('fr-FR')}</TableCell>
                    <TableCell className="uppercase">{m.product}</TableCell>
                    <TableCell>
                      <Badge variant={m.direction === 'in' ? 'success' : 'warning'}>{m.direction === 'in' ? 'Entrée' : 'Sortie'}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{Number(m.litres).toLocaleString('fr-FR')} L</TableCell>
                    <TableCell className="font-mono text-sm">{m.vehicleId ? vehicleName(m.vehicleId) : '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteTankMovement(m.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {tab === 'maintenance' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Nouvelle vidange / entretien</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Camion</Label>
                <Select value={oilForm.vehicleId} onValueChange={v => setOilForm(f => ({ ...f, vehicleId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Choisir…" /></SelectTrigger>
                  <SelectContent>
                    {vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input type="date" value={oilForm.date} onChange={e => setOilForm(f => ({ ...f, date: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Km à la vidange</Label>
                <Input type="number" value={oilForm.kmAtChange} onChange={e => setOilForm(f => ({ ...f, kmAtChange: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Prochaine échéance (km)</Label>
                <Input type="number" value={oilForm.nextDueKm} onChange={e => setOilForm(f => ({ ...f, nextDueKm: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Prochaine échéance (date)</Label>
                <Input type="date" value={oilForm.nextDueDate} onChange={e => setOilForm(f => ({ ...f, nextDueDate: e.target.value }))} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Éléments changés</Label>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {OIL_ELEMENTS.map(el => (
                    <label key={el.key} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!oilForm.elements[el.key]}
                        onChange={e => setOilForm(f => ({ ...f, elements: { ...f.elements, [el.key]: e.target.checked } }))}
                        className="h-4 w-4 rounded border border-input bg-background accent-primary"
                      />
                      {el.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input value={oilForm.note} onChange={e => setOilForm(f => ({ ...f, note: e.target.value }))} />
              </div>
              <div className="flex items-end">
                <Button variant="gradient" onClick={addOilChange} disabled={!oilForm.vehicleId || !oilForm.date || !oilForm.kmAtChange}>
                  <Plus className="h-4 w-4" />
                  Ajouter
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Camion</TableHead>
                  <TableHead>Km</TableHead>
                  <TableHead>Éléments</TableHead>
                  <TableHead>Prochaine échéance</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {oilChanges.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      Aucune vidange enregistrée.
                    </TableCell>
                  </TableRow>
                )}
                {oilChanges.map(o => {
                  const due = o.nextDueDate && new Date(o.nextDueDate).getTime() < Date.now();
                  const changed = OIL_ELEMENTS.filter(el => o.elements?.[el.key]).map(el => el.label);
                  return (
                    <TableRow key={o.id}>
                      <TableCell>{new Date(o.date).toLocaleDateString('fr-FR')}</TableCell>
                      <TableCell className="font-mono text-sm">{vehicleName(o.vehicleId)}</TableCell>
                      <TableCell>{o.kmAtChange.toLocaleString('fr-FR')} km</TableCell>
                      <TableCell className="text-xs">{changed.length > 0 ? changed.join(', ') : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={due ? 'destructive' : 'muted'}>
                          {o.nextDueKm ? `${o.nextDueKm.toLocaleString('fr-FR')} km` : ''}
                          {o.nextDueKm && o.nextDueDate ? ' · ' : ''}
                          {o.nextDueDate ? new Date(o.nextDueDate).toLocaleDateString('fr-FR') : ''}
                          {!o.nextDueKm && !o.nextDueDate ? '—' : ''}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteOilChange(o.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      <Dialog open={!!selectedVehicle} onOpenChange={open => !open && setSelectedVehicleId(null)}>
        <DialogContent className="max-w-2xl">
          {selectedVehicle && (
            <>
              <DialogHeader>
                <DialogTitle className="font-mono">Camion {selectedVehicle.v.plate}</DialogTitle>
                <DialogDescription>
                  {selectedVehicle.v.type}
                  {selectedVehicle.v.capacityKg ? ` · ${selectedVehicle.v.capacityKg.toLocaleString('fr-FR')} kg` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Conso. moyenne', value: selectedVehicle.avg !== null ? `${selectedVehicle.avg.toFixed(1)} L/100` : '—' },
                  { label: 'Dernier km', value: selectedVehicle.lastKm ? selectedVehicle.lastKm.toLocaleString('fr-FR') : '—' },
                  { label: 'Vidanges', value: selectedOilChanges.length },
                  { label: 'Documents', value: selectedDocuments.length },
                ].map(k => (
                  <div key={k.label} className="rounded-md border border-border px-3 py-2">
                    <div className="text-lg font-bold tracking-tight">{k.value}</div>
                    <div className="text-xs text-muted-foreground">{k.label}</div>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="mb-2 text-sm font-semibold">Consommation par relevé</h4>
                {selectedFuelRecords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun relevé carburant.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedFuelRecords.map(f => {
                      const km = f.kmEnd - f.kmStart;
                      const consumption = km > 0 ? (Number(f.dieselLitres) / km) * 100 : 0;
                      return (
                        <div key={f.id} className="flex items-center gap-3 text-sm">
                          <span className="w-24 shrink-0 text-xs text-muted-foreground">
                            {new Date(f.departureDate).toLocaleDateString('fr-FR')}
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (consumption / maxConsumption) * 100)}%` }} />
                          </div>
                          <span className="w-20 shrink-0 text-right font-mono tabular-nums">{consumption.toFixed(1)} L/100</span>
                          <span className="w-16 shrink-0 text-right text-xs text-muted-foreground">{km} km</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-sm font-semibold">Historique entretien</h4>
                {selectedOilChanges.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune vidange enregistrée.</p>
                ) : (
                  <ul className="space-y-2">
                    {selectedOilChanges.map(o => {
                      const changed = OIL_ELEMENTS.filter(el => o.elements?.[el.key]).map(el => el.label);
                      return (
                        <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                          <span>
                            <strong>{new Date(o.date).toLocaleDateString('fr-FR')}</strong>
                            <span className="ml-2 text-muted-foreground">{o.kmAtChange.toLocaleString('fr-FR')} km</span>
                            {changed.length > 0 && <span className="ml-2 text-xs text-muted-foreground">{changed.join(', ')}</span>}
                          </span>
                          {(o.nextDueKm || o.nextDueDate) && (
                            <Badge variant={o.nextDueDate && new Date(o.nextDueDate).getTime() < Date.now() ? 'destructive' : 'muted'}>
                              {o.nextDueKm ? `${o.nextDueKm.toLocaleString('fr-FR')} km` : ''}
                              {o.nextDueKm && o.nextDueDate ? ' · ' : ''}
                              {o.nextDueDate ? new Date(o.nextDueDate).toLocaleDateString('fr-FR') : ''}
                            </Badge>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-sm font-semibold">Documents et expirations</h4>
                {selectedDocuments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun document.</p>
                ) : (
                  <ul className="space-y-2">
                    {selectedDocuments.map(d => {
                      const state = expiryState(d.expiresAt);
                      return (
                        <li key={d.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                          <span>{documentTypeLabel(d.type)}</span>
                          <span className="flex items-center gap-2">
                            <span className="text-muted-foreground">{new Date(d.expiresAt).toLocaleDateString('fr-FR')}</span>
                            <Badge variant={state.variant}>{state.label}</Badge>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
