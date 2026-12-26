import React, { useState } from 'react';
import { toast } from 'sonner';
import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const COUNTRIES = [
  { code: 'MA', label: 'Maroc' },
  { code: 'FR', label: 'France' },
  { code: 'ES', label: 'Espagne' },
  { code: 'PT', label: 'Portugal' },
  { code: 'IT', label: 'Italie' },
  { code: 'BE', label: 'Belgique' },
  { code: 'NL', label: 'Pays-Bas' },
  { code: 'DE', label: 'Allemagne' },
];

interface QuickLocationFormProps {
  target: 'origin' | 'destination';
  onCreated: (location: any) => void;
  onCancel: () => void;
}

/** Enter a place that is not in the list yet (for example a departure city) and select it at once. */
export function QuickLocationForm({ target, onCreated, onCancel }: QuickLocationFormProps) {
  const [form, setForm] = useState({ name: '', address1: '', city: '', state: '', country: 'MA' });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form.name.trim() || !form.address1.trim() || !form.city.trim()) {
      toast.error('Le nom, l’adresse et la ville sont obligatoires.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          address1: form.address1.trim(),
          city: form.city.trim(),
          state: form.state.trim() || undefined,
          country: form.country,
        }),
      });
      const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      if (!res.ok || json.error || !json.data) throw new Error(json.error || 'Lieu non enregistré');
      toast.success(`Lieu « ${json.data.name} » enregistré`);
      onCreated(json.data);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <CardTitle className="text-base">
          {target === 'origin' ? 'Saisir un point de départ' : 'Saisir une destination'}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label>Nom du lieu</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Ex. Plateforme Kénitra"
          />
        </div>
        <div className="space-y-2">
          <Label>Adresse</Label>
          <Input
            value={form.address1}
            onChange={(e) => setForm({ ...form, address1: e.target.value })}
            placeholder="Ex. Zone industrielle, route de Rabat"
          />
        </div>
        <div className="space-y-2">
          <Label>Ville</Label>
          <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Ex. Kénitra" />
        </div>
        <div className="space-y-2">
          <Label>Région (facultatif)</Label>
          <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Pays</Label>
          <Select value={form.country} onValueChange={(country) => setForm({ ...form, country })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COUNTRIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end justify-end gap-2 md:col-span-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Annuler</Button>
          <Button type="button" onClick={save} disabled={saving}>Enregistrer et sélectionner</Button>
        </div>
      </CardContent>
    </Card>
  );
}
