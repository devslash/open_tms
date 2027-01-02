import { useEffect, useState } from 'react';
import { CircleAlert, Loader2, Plus } from 'lucide-react';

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

interface Carrier { id: string; name: string; }
interface Cutoff {
  id: string;
  carrierId: string;
  locationId: string | null;
  dayOfWeek: number;
  cutoffLocalTime: string;
  timezone: string;
  serviceLevel: string | null;
  notes: string | null;
  active: boolean;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function VNextCarrierCutoffs() {
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [selectedCarrier, setSelectedCarrier] = useState('');
  const [cutoffs, setCutoffs] = useState<Cutoff[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ dayOfWeek: 1, cutoffLocalTime: '16:30', timezone: 'UTC', serviceLevel: '', notes: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/api/v1/carriers`).then(r => r.json()).then(json => setCarriers(json.data || []));
  }, []);

  const loadCutoffs = (id: string) => {
    setLoading(true);
    fetch(`${API_URL}/api/v1/carriers/${id}/cutoffs`)
      .then(r => r.json())
      .then(json => setCutoffs(json.data || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => { if (selectedCarrier) loadCutoffs(selectedCarrier); else setCutoffs([]); }, [selectedCarrier]);

  const handleCreate = async () => {
    if (!selectedCarrier) return;
    setError('');
    const res = await fetch(`${API_URL}/api/v1/carriers/${selectedCarrier}/cutoffs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dayOfWeek: form.dayOfWeek,
        cutoffLocalTime: form.cutoffLocalTime,
        timezone: form.timezone,
        serviceLevel: form.serviceLevel || undefined,
        notes: form.notes || undefined,
      }),
    });
    const data = await res.json();
    if (data.error) setError(data.error);
    else { setShowCreate(false); loadCutoffs(selectedCarrier); }
  };

  const handleToggle = async (c: Cutoff) => {
    await fetch(`${API_URL}/api/v1/carrier-cutoffs/${c.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !c.active }),
    });
    loadCutoffs(selectedCarrier);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette ligne de cutoff ?')) return;
    await fetch(`${API_URL}/api/v1/carrier-cutoffs/${id}`, { method: 'DELETE' });
    loadCutoffs(selectedCarrier);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Seuils des transporteurs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configurez l'heure limite de transfert par jour pour chaque transporteur. Le moniteur de seuil compare l'heure de disponibilité prévue de chaque envoi ouvert avec ces lignes et signale un problème lorsque les envois sont à risque.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-4">
          <Select value={selectedCarrier} onValueChange={setSelectedCarrier}>
            <SelectTrigger className="w-[260px]">
              <SelectValue placeholder="Sélectionnez un transporteur..." />
            </SelectTrigger>
            <SelectContent>
              {carriers.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedCarrier && (
            <Button variant="gradient" className="ml-auto" onClick={() => setShowCreate(v => !v)}>
              <Plus className="h-4 w-4" />
              Nouveau seuil
            </Button>
          )}
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="h-5 w-5" />
          {error}
        </div>
      )}

      {selectedCarrier && showCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Nouvelle ligne de seuil</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Jour de la semaine</Label>
                <Select value={String(form.dayOfWeek)} onValueChange={v => setForm(f => ({ ...f, dayOfWeek: parseInt(v) }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((d, i) => (
                      <SelectItem key={i} value={String(i)}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Heure limite (HH:mm, locale)</Label>
                <Input value={form.cutoffLocalTime} onChange={e => setForm(f => ({ ...f, cutoffLocalTime: e.target.value }))} placeholder="16:30" />
              </div>
              <div className="space-y-2">
                <Label>Fuseau horaire (IANA)</Label>
                <Input value={form.timezone} onChange={e => setForm(f => ({ ...f, timezone: e.target.value }))} placeholder="America/New_York" />
              </div>
              <div className="space-y-2">
                <Label>Niveau de service (optionnel)</Label>
                <Input value={form.serviceLevel} onChange={e => setForm(f => ({ ...f, serviceLevel: e.target.value }))} placeholder="ground" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="flex gap-2">
              <Button variant="gradient" onClick={handleCreate}>Créer</Button>
              <Button variant="outline" onClick={() => setShowCreate(false)}>Annuler</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedCarrier && (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Jour</TableHead>
                <TableHead>Seuil</TableHead>
                <TableHead>Fuseau horaire</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
                  </TableCell>
                </TableRow>
              )}
              {!loading && cutoffs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                    Aucune ligne de seuil configurée pour ce transporteur.
                  </TableCell>
                </TableRow>
              )}
              {cutoffs.map(c => (
                <TableRow key={c.id}>
                  <TableCell className="font-semibold">{DAYS[c.dayOfWeek]}</TableCell>
                  <TableCell><code className="text-xs">{c.cutoffLocalTime}</code></TableCell>
                  <TableCell>{c.timezone}</TableCell>
                  <TableCell>{c.serviceLevel ?? '-'}</TableCell>
                  <TableCell>
                    <Badge variant={c.active ? 'success' : 'muted'}>{c.active ? 'Active' : 'Disabled'}</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.notes ?? ''}</TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleToggle(c)}>{c.active ? 'Disable' : 'Enable'}</Button>
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => handleDelete(c.id)}>Supprimer</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
