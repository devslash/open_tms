import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  Building,
  ChevronRight,
  CircleAlert,
  Crosshair,
  Factory,
  Loader2,
  MapPin,
  Network,
  Save,
  Shapes,
  ShieldCheck,
  Ship,
  Store,
  Tag,
  Train,
  User,
  Warehouse,
} from 'lucide-react';

import { API_URL } from '../api';
import { getApiErrorMessage, getErrorMessage, readApiError } from '@/lib/apiFeedback';
import { LOCATION_TYPE_META } from './locationTypesMeta';
import GeofenceEditor, { type GeofenceValue } from '../components/GeofenceEditor';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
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

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info' | 'muted';

const LOCATION_TYPE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  warehouse: Warehouse,
  distribution_centre: Network,
  cross_dock: ArrowRightLeft,
  terminal: Building,
  port: Ship,
  rail_yard: Train,
  customer: Store,
  store: Store,
  manufacturing: Factory,
};

const LOCATION_TYPE_VARIANT: Record<string, BadgeVariant> = {
  warehouse: 'default',
  distribution_centre: 'info',
  cross_dock: 'warning',
  terminal: 'secondary',
  port: 'info',
  rail_yard: 'secondary',
  customer: 'success',
  store: 'success',
  manufacturing: 'destructive',
};

export default function VNextCreateLocation() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [name, setName] = useState('');
  const [address1, setAddress1] = useState('');
  const [address2, setAddress2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('');

  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const [locationType, setLocationType] = useState('');
  const [appointmentRequired, setAppointmentRequired] = useState(false);
  const [dockCount, setDockCount] = useState('');
  const [maxTrailerLengthFt, setMaxTrailerLengthFt] = useState('');

  const [crossDockCapable, setCrossDockCapable] = useState(false);
  const [hasColdStorage, setHasColdStorage] = useState(false);
  const [hasHazmatCert, setHasHazmatCert] = useState(false);
  const [hasBondedStorage, setHasBondedStorage] = useState(false);

  const [geofenceValue, setGeofenceValue] = useState<GeofenceValue | null>(null);
  const [existingGeofenceId, setExistingGeofenceId] = useState<string | null>(null);
  const [geofenceDirty, setGeofenceDirty] = useState(false);
  const [geofenceError, setGeofenceError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    // Reset on every id change (including switching to the create route) — otherwise a
    // location with no saved geofence would keep showing whichever one was last loaded.
    setGeofenceValue(null);
    setExistingGeofenceId(null);
    setGeofenceDirty(false);
    setGeofenceError(null);

    if (!id) return;
    setLoading(true);
    fetch(`${API_URL}/api/v1/locations/${id}`)
      .then(async r => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok || json.error) throw new Error(getApiErrorMessage(json, 'Impossible de charger le lieu.'));
        return json;
      })
      .then(json => {
        const l = json.data;
        if (!l) return;
        setName(l.name || '');
        setAddress1(l.address1 || '');
        setAddress2(l.address2 || '');
        setCity(l.city || '');
        setState(l.state || '');
        setPostalCode(l.postalCode || '');
        setCountry(l.country || '');
        setLatitude(l.lat != null ? String(l.lat) : '');
        setLongitude(l.lng != null ? String(l.lng) : '');
        setContactName(l.contactName || '');
        setPhone(l.contactPhone || '');
        setEmail(l.contactEmail || '');
        setLocationType(l.locationType || '');
        setAppointmentRequired(l.appointmentRequired || false);
        setDockCount(l.dockCount != null ? String(l.dockCount) : '');
        setMaxTrailerLengthFt(l.maxTrailerLengthFt != null ? String(l.maxTrailerLengthFt) : '');
        const caps = l.facilityCapabilities || {};
        setCrossDockCapable(caps.crossDockCapable || false);
        setHasColdStorage(caps.hasColdStorage || false);
        setHasHazmatCert(caps.hasHazmatCert || false);
        setHasBondedStorage(caps.hasBondedStorage || false);
        const geofence = (l.geofences || [])[0];
        if (geofence) {
          setExistingGeofenceId(geofence.id);
          setGeofenceValue({ name: geofence.name, shapeType: geofence.shapeType, geometry: geofence.geometry });
        }
      })
      .catch(err => setSubmitError(getErrorMessage(err, 'Impossible de charger le lieu.')))
      .finally(() => setLoading(false));
  }, [id]);

  const archiveLocation = async () => {
    if (!id) return;
    setArchiving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/locations/${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'L’archivage du lieu a échoué.'));
      }
      toast.success('Lieu archivé.');
      navigate('/locations');
    } catch (err: any) {
      const message = getErrorMessage(err, 'L’archivage du lieu a échoué.');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setArchiving(false);
      setConfirmArchive(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitError('');
    // An out-of-bounds shape reaches us as a null geofence, which would otherwise save the location
    // with no geofence (or delete the existing one on edit).
    if (geofenceError) {
      const message = `Corrigez le géofence avant d’enregistrer : ${geofenceError}`;
      setSubmitError(message);
      toast.error(message);
      return;
    }
    setSubmitting(true);
    try {
      const body: any = {
        name, address1, address2, city, state, postalCode, country,
        lat: latitude ? parseFloat(latitude) : undefined,
        lng: longitude ? parseFloat(longitude) : undefined,
        locationType: locationType || undefined,
        appointmentRequired,
        dockCount: dockCount ? parseInt(dockCount, 10) : undefined,
        maxTrailerLengthFt: maxTrailerLengthFt ? parseInt(maxTrailerLengthFt, 10) : undefined,
        contactName: contactName || undefined,
        contactPhone: phone || undefined,
        contactEmail: email || undefined,
        facilityCapabilities: {
          crossDockCapable,
          hasColdStorage,
          hasHazmatCert,
          hasBondedStorage,
        },
      };
      const url = isEdit ? `${API_URL}/api/v1/locations/${id}` : `${API_URL}/api/v1/locations`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, isEdit
          ? 'La mise à jour du lieu a échoué.'
          : 'La création du lieu a échoué.'));
      }
      const newId = json.data?.id ?? id;
      const label = json.data?.name || name || newId?.slice(0, 8);

      if (geofenceDirty && newId) {
        try {
          if (geofenceValue) {
            const geofenceBody = {
              entityType: 'location',
              entityId: newId,
              name: geofenceValue.name,
              shapeType: geofenceValue.shapeType,
              geometry: geofenceValue.geometry,
            };
            const geofenceRes = existingGeofenceId
              ? await fetch(`${API_URL}/api/v1/geofences/${existingGeofenceId}`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: geofenceValue.name,
                    shapeType: geofenceValue.shapeType,
                    geometry: geofenceValue.geometry,
                  }),
                })
              : await fetch(`${API_URL}/api/v1/geofences`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(geofenceBody),
                });
            if (!geofenceRes.ok) throw new Error(await readApiError(geofenceRes, 'L’enregistrement du géofence a échoué.'));
          } else if (existingGeofenceId) {
            const geofenceRes = await fetch(`${API_URL}/api/v1/geofences/${existingGeofenceId}`, {
              method: 'DELETE',
            });
            if (!geofenceRes.ok) throw new Error(await readApiError(geofenceRes, 'La suppression du géofence a échoué.'));
          }
        } catch (geofenceErr: any) {
          toast.warning(`Lieu enregistré, mais le géofence n’a pas pu être enregistré : ${getErrorMessage(geofenceErr, 'erreur inconnue')}`);
        }
      }

      if (isEdit) {
        toast.success(`Lieu ${label} mis à jour.`);
      } else {
        toast.success(`Lieu ${label} créé avec succès.`, {
          action: newId ? { label: 'Voir', onClick: () => navigate(`/locations/${newId}/edit`) } : undefined,
        });
      }
      navigate('/locations');
    } catch (err: any) {
      const message = getErrorMessage(err, 'L’enregistrement du lieu a échoué.');
      setSubmitError(message);
      toast.error(message);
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

  const selectedTypeMeta = locationType ? LOCATION_TYPE_META[locationType] : null;
  const SelectedTypeIcon = locationType ? (LOCATION_TYPE_ICONS[locationType] || MapPin) : null;
  const selectedTypeVariant: BadgeVariant = locationType ? (LOCATION_TYPE_VARIANT[locationType] || 'secondary') : 'secondary';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/locations" className="hover:text-foreground">
          <ArrowLeft className="inline h-4 w-4" /> Lieux
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{isEdit ? 'Modifier le lieu' : 'Nouveau lieu'}</span>
      </div>

      <h1 className="text-3xl font-bold tracking-tight">{isEdit ? 'Modifier le lieu' : 'Nouveau lieu'}</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Informations du lieu
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Nom</Label>
            <Input type="text" placeholder="Nom du lieu" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Adresse — ligne 1</Label>
            <Input type="text" placeholder="Adresse" value={address1} onChange={e => setAddress1(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Adresse — ligne 2</Label>
            <Input type="text" placeholder="Complément d’adresse (bâtiment, étage…)" value={address2} onChange={e => setAddress2(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Ville</Label>
            <Input type="text" placeholder="Ville" value={city} onChange={e => setCity(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Région / province</Label>
            <Input type="text" placeholder="Région ou province" value={state} onChange={e => setState(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Code postal</Label>
            <Input type="text" placeholder="Code postal" value={postalCode} onChange={e => setPostalCode(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Pays</Label>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger>
                <SelectValue placeholder="Sélectionner un pays…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MA">Maroc</SelectItem>
                <SelectItem value="ES">Espagne</SelectItem>
                <SelectItem value="FR">France</SelectItem>
                <SelectItem value="BE">Belgique</SelectItem>
                <SelectItem value="NL">Pays-Bas</SelectItem>
                <SelectItem value="IT">Italie</SelectItem>
                <SelectItem value="PT">Portugal</SelectItem>
                <SelectItem value="DE">Allemagne</SelectItem>
                <SelectItem value="GB">Royaume-Uni</SelectItem>
                <SelectItem value="SN">Sénégal</SelectItem>
                <SelectItem value="CI">Côte d’Ivoire</SelectItem>
                <SelectItem value="MR">Mauritanie</SelectItem>
                <SelectItem value="TN">Tunisie</SelectItem>
                <SelectItem value="DZ">Algérie</SelectItem>

              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-primary" />
            Classification et installation
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Type de lieu</Label>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <Select value={locationType} onValueChange={setLocationType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un type…" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(LOCATION_TYPE_META).map(([value, meta]) => (
                      <SelectItem key={value} value={value}>{meta.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedTypeMeta && SelectedTypeIcon && (
                <Badge variant={selectedTypeVariant} className="whitespace-nowrap">
                  <SelectedTypeIcon className="mr-1 h-3.5 w-3.5" />
                  {selectedTypeMeta.label}
                </Badge>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Nombre de quais</Label>
            <Input type="number" min="0" step="1" placeholder="Nombre de quais" value={dockCount} onChange={e => setDockCount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Longueur maximale de remorque (pieds)</Label>
            <Input type="number" min="0" step="1" placeholder="Ex. : 53" value={maxTrailerLengthFt} onChange={e => setMaxTrailerLengthFt(e.target.value)} />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={appointmentRequired}
                onChange={e => setAppointmentRequired(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Rendez-vous obligatoire
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Équipements et capacités
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={crossDockCapable}
                onChange={e => setCrossDockCapable(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Peut effectuer du transbordement
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={hasColdStorage}
                onChange={e => setHasColdStorage(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Stockage frigorifique
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={hasHazmatCert}
                onChange={e => setHasHazmatCert(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Certifié matières dangereuses
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={hasBondedStorage}
                onChange={e => setHasBondedStorage(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Entrepôt sous douane
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-primary" />
            Coordonnées géographiques
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Latitude</Label>
            <Input type="number" step="any" placeholder="Ex. : 41.8827" value={latitude} onChange={e => setLatitude(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Longitude</Label>
            <Input type="number" step="any" placeholder="Ex. : -7.5898" value={longitude} onChange={e => setLongitude(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shapes className="h-4 w-4 text-primary" />
            Geofence
          </CardTitle>
        </CardHeader>
        <CardContent>
          <GeofenceEditor
            key={id ?? 'new'}
            value={geofenceValue}
            onChange={(next) => { setGeofenceValue(next); setGeofenceDirty(true); }}
            onErrorChange={setGeofenceError}
            centerLat={latitude ? parseFloat(latitude) : null}
            centerLng={longitude ? parseFloat(longitude) : null}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            Contact
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Nom du contact</Label>
            <Input type="text" placeholder="Nom complet" value={contactName} onChange={e => setContactName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Téléphone</Label>
            <Input type="tel" placeholder="+212 6 00 00 00 00" value={phone} onChange={e => setPhone(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Adresse e-mail</Label>
            <Input type="email" placeholder="email@example.com" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {submitError && (
        <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="h-5 w-5" />
          {submitError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isEdit && (
          <Button
            variant="outline"
            className="mr-auto text-destructive hover:text-destructive"
            onClick={() => setConfirmArchive(true)}
            disabled={submitting || archiving}
          >
            <Archive className="h-4 w-4" /> Archiver le lieu
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link to="/locations">Annuler</Link>
        </Button>
        <Button variant="gradient" onClick={handleSubmit} disabled={submitting}>
          <Save className="h-4 w-4" />
          {submitting ? 'Enregistrement…' : isEdit ? 'Mettre à jour le lieu' : 'Enregistrer le lieu'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="Archiver ce lieu ?"
        description="Règle de gestion : le lieu sera retiré des listes actives et ne sera plus proposé pour les nouveaux trajets. Les trajets existants restent inchangés."
        confirmLabel="Archiver le lieu"
        tone="destructive"
        loading={archiving}
        onConfirm={archiveLocation}
      />
    </div>
  );
}
