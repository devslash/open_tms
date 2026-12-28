import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ChevronRight,
  CircleAlert,
  Info,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plus,
  Route,
  Save,
  Trash2,
} from 'lucide-react';

import { API_URL } from '../api';
import RouteEditor from '../components/RouteEditor';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Stop {
  id: number;
  location: string;
  order: number;
  purpose: string;
}

// Informational only â€” doesn't affect routing/rating, just labels what a
// hub-and-spoke stop is for.
const STOP_PURPOSES = [
  { key: 'pickup', label: 'Chargement' },
  { key: 'dropoff', label: 'Déchargement' },
  { key: 'cross_dock', label: 'Transbordement' },
  { key: 'fuel', label: 'Carburant' },
  { key: 'rest', label: 'Repos' },
  { key: 'hub', label: 'Plateforme' },
  { key: 'customs', label: 'Douane' },
  { key: 'other', label: 'Autre' },
];

interface RouteData {
  encodedPolyline: string;
  distanceMeters: number;
  durationSeconds: number;
  summary: string;
  waypoints: Array<{ lat: number; lng: number }>;
  /** 'google' follows the road network; 'manual' follows the line the planner drew. */
  provider: 'google' | 'manual';
}

let stopIdCounter = 0;

export default function VNextCreateLane() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [distance, setDistance] = useState('');
  const [distanceUnit, setDistanceUnit] = useState('mi');
  const [targetRate, setTargetRate] = useState('');
  const [rateCurrency, setRateCurrency] = useState('USD');
  const [serviceLevel, setServiceLevel] = useState('FTL');
  const [notes, setNotes] = useState('');
  const [stops, setStops] = useState<Stop[]>([]);

  const [apiLocations, setApiLocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [routeData, setRouteData] = useState<RouteData | null>(null);
  const [corridorMeters, setCorridorMeters] = useState(5000);
  const [existingRoute, setExistingRoute] = useState<any>(null);
  const [savingRoute, setSavingRoute] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/locations`).then(r => r.json())
      .then(json => setApiLocations(json.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetch(`${API_URL}/api/v1/lanes/${id}`)
      .then(r => { if (!r.ok) throw new Error('Échec du chargement'); return r.json(); })
      .then(json => {
        const l = json.data;
        if (!l) return;
        setOrigin(l.originId || '');
        setDestination(l.destinationId || '');
        setDistance(l.distance != null ? String(l.distance) : '');
        setNotes(l.notes || '');
        setServiceLevel(l.serviceLevel || 'FTL');
        if (l.stops && l.stops.length > 0) {
          setStops(l.stops.map((s: any, i: number) => {
            stopIdCounter += 1;
            return { id: stopIdCounter, location: s.locationId || '', order: s.order || i + 1, purpose: s.purpose || '' };
          }));
        }
        if (l.route) {
          setExistingRoute(l.route);
          setCorridorMeters(l.route.corridorMeters || 5000);
        }
      })
      .catch(err => setSubmitError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async () => {
    setSubmitError('');
    setSubmitting(true);
    try {
      const body: any = {
        originId: origin, destinationId: destination,
        distance: distance ? parseFloat(distance) : undefined,
        notes, serviceLevel,
        stops: stops.filter(s => s.location).map(s => ({ locationId: s.location, order: s.order, purpose: s.purpose || undefined })),
      };
      const url = isEdit ? `${API_URL}/api/v1/lanes/${id}` : `${API_URL}/api/v1/lanes`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Échec de l'enregistrement de la ligne.");
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      const savedLaneId = json.data?.id || id;

      if (routeData && savedLaneId) {
        setSavingRoute(true);
        try {
          await fetch(`${API_URL}/api/v1/lanes/${savedLaneId}/route`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              encodedPolyline: routeData.encodedPolyline,
              distanceMeters: routeData.distanceMeters,
              durationSeconds: routeData.durationSeconds,
              summary: routeData.summary,
              corridorMeters,
              waypoints: routeData.waypoints,
              provider: routeData.provider,
            }),
          });
        } catch {
          console.warn("Échec de l'enregistrement route data");
        }
        setSavingRoute(false);
      }

      const label = json.data?.name || savedLaneId?.slice(0, 8) || 'ligne';
      if (isEdit) {
        toast.success(`Ligne ${label} mise à jour.`);
      } else {
        toast.success(`Ligne ${label} créée.`, {
          action: savedLaneId
            ? { label: 'Voir', onClick: () => navigate(`/lanes/${savedLaneId}`) }
            : undefined,
        });
      }
      navigate('/lanes');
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

  const originLoc = apiLocations.find(l => l.id === origin);
  const destLoc = apiLocations.find(l => l.id === destination);
  const originLabel = originLoc?.name || '';
  const destLabel = destLoc?.name || '';

  const originLatLng = originLoc?.lat && originLoc?.lng
    ? { lat: originLoc.lat, lng: originLoc.lng }
    : null;
  const destLatLng = destLoc?.lat && destLoc?.lng
    ? { lat: destLoc.lat, lng: destLoc.lng }
    : null;

  const stopLatLngs = stops
    .filter(s => s.location)
    .map(s => {
      const loc = apiLocations.find(l => l.id === s.location);
      return loc?.lat && loc?.lng ? { lat: loc.lat, lng: loc.lng } : null;
    })
    .filter(Boolean) as Array<{ lat: number; lng: number }>;

  const addStop = () => {
    stopIdCounter += 1;
    setStops(prev => [...prev, { id: stopIdCounter, location: '', order: prev.length + 1, purpose: '' }]);
  };

  const updateStop = (sid: number, field: keyof Stop, value: string | number) => {
    setStops(prev => prev.map(s => s.id === sid ? { ...s, [field]: value } : s));
  };

  const removeStop = (sid: number) => {
    setStops(prev => prev.filter(s => s.id !== sid).map((s, i) => ({ ...s, order: i + 1 })));
  };

  const handleRouteChange = (route: RouteData) => {
    setRouteData(route);
    const distanceMiles = (route.distanceMeters / 1609.34).toFixed(1);
    setDistance(distanceMiles);
    setDistanceUnit('mi');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/lanes" className="hover:text-foreground">
          <ArrowLeft className="inline h-4 w-4" /> Lignes de transport
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{isEdit ? 'Modifier la ligne' : 'Nouvelle ligne'}</span>
      </div>

      <h1 className="text-3xl font-bold tracking-tight">{isEdit ? 'Modifier la ligne' : 'Nouvelle ligne'}</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Route className="h-4 w-4 text-primary" />
            Itinéraire
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Lieu de départ</Label>
              <Select value={origin} onValueChange={setOrigin}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner le lieu de départ…" />
                </SelectTrigger>
                <SelectContent>
                  {apiLocations.map((loc: any) => (
                    <SelectItem key={loc.id} value={loc.id}>{loc.name} - {loc.city}, {loc.state}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Lieu d’arrivée</Label>
              <Select value={destination} onValueChange={setDestination}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner le lieu d’arrivée…" />
                </SelectTrigger>
                <SelectContent>
                  {apiLocations.map((loc: any) => (
                    <SelectItem key={loc.id} value={loc.id}>{loc.name} - {loc.city}, {loc.state}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {(origin || destination) && (
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-success" />
                <span className="text-sm font-medium">{originLabel || 'Départ'}</span>
              </div>
              <div className="h-px flex-1 bg-border" />
              {stops.length > 0 && stops.map((stop, i) => {
                const stopLabel = apiLocations.find(l => l.id === stop.location)?.name || `Étape ${i + 1}`;
                const purposeLabel = STOP_PURPOSES.find(p => p.key === stop.purpose)?.label;
                return (
                  <React.Fragment key={stop.id}>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-warning" />
                      <span className="text-xs text-muted-foreground">
                        {stopLabel}{purposeLabel ? ` (${purposeLabel})` : ''}
                      </span>
                    </div>
                    <div className="h-px flex-1 bg-border" />
                  </React.Fragment>
                );
              })}
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
                <span className="text-sm font-medium">{destLabel || 'Arrivée'}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapIcon className="h-4 w-4 text-primary" />
            Itinéraire prévisionnel
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            L’itinéraire prévisionnel sert à détecter les écarts. Sélectionnez des lieux de départ et d’arrivée géolocalisés pour calculer l’itinéraire.
            {originLatLng && destLatLng && ' Faites glisser la ligne bleue sur la carte pour ajuster le trajet prévu.'}
          </p>

          <RouteEditor
            origin={originLatLng}
            destination={destLatLng}
            stops={stopLatLngs}
            existingPolyline={existingRoute?.encodedPolyline}
            corridorMeters={corridorMeters}
            onRouteChange={handleRouteChange}
            height={400}
            editable={true}
          />

          {(routeData || existingRoute) && (
            <div className="max-w-md space-y-2">
              <Label>Écart autorisé autour de l’itinéraire (mètres)</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={100}
                  max={50000}
                  step={500}
                  value={corridorMeters}
                  onChange={e => setCorridorMeters(parseInt(e.target.value) || 5000)}
                />
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  ({(corridorMeters / 1000).toFixed(1)} km / {(corridorMeters / 1609.34).toFixed(1)} mi)
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Une alerte est déclenchée si un voyage s’éloigne de l’itinéraire au-delà de cette distance.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            Détails
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Distance</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder="0"
                value={distance}
                onChange={e => setDistance(e.target.value)}
                className="flex-1"
              />
              <Select value={distanceUnit} onValueChange={setDistanceUnit}>
                <SelectTrigger className="w-[80px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mi">mi</SelectItem>
                  <SelectItem value="km">km</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {routeData && (
              <p className="text-xs text-success">Auto-calculated from route</p>
            )}
          </div>
          <div className="space-y-2">
              <Label>Tarif cible</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder="0.00"
                value={targetRate}
                onChange={e => setTargetRate(e.target.value)}
                className="flex-1"
              />
              <Select value={rateCurrency} onValueChange={setRateCurrency}>
                <SelectTrigger className="w-[90px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USD">USD</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="GBP">GBP</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Type de service</Label>
            <Select value={serviceLevel} onValueChange={setServiceLevel}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FTL">FTL</SelectItem>
                <SelectItem value="LTL">LTL</SelectItem>
                <SelectItem value="Both">Les deux</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Notes</Label>
            <textarea
              rows={3}
              placeholder="Notes complémentaires sur la ligne…"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Étapes intermédiaires
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Ajoutez des étapes intermédiaires à l’itinéraire. Elles seront utilisées comme points de passage.
          </p>

          {stops.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucune étape intermédiaire. Cliquez ci-dessous pour en ajouter une.
            </p>
          )}

          {stops.map((stop) => (
            <div key={stop.id} className="flex items-end gap-3">
              <div className="flex-1 space-y-2">
                <Label>Lieu</Label>
                <Select value={stop.location} onValueChange={v => updateStop(stop.id, 'location', v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un lieu…" />
                  </SelectTrigger>
                  <SelectContent>
                    {apiLocations.map((loc: any) => (
                      <SelectItem key={loc.id} value={loc.id}>{loc.name} - {loc.city}, {loc.state}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-24 space-y-2">
                <Label>Ordre</Label>
                <Input
                  type="number"
                  min={1}
                  value={stop.order}
                  onChange={e => updateStop(stop.id, 'order', parseInt(e.target.value) || 1)}
                />
              </div>
              <div className="w-40 space-y-2">
                <Label>Type d’étape</Label>
                <Select value={stop.purpose} onValueChange={v => updateStop(stop.id, 'purpose', v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Aucun type" />
                  </SelectTrigger>
                  <SelectContent>
                    {STOP_PURPOSES.map(p => (
                      <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="outline"
                size="icon"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => removeStop(stop.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}

          <div>
            <Button variant="outline" onClick={addStop}>
              <Plus className="h-4 w-4" />
              Ajouter une étape
            </Button>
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
        <Button variant="outline" asChild>
          <Link to="/lanes">Annuler</Link>
        </Button>
        <Button variant="gradient" onClick={handleSubmit} disabled={submitting || savingRoute}>
          <Save className="h-4 w-4" />
          {submitting || savingRoute ? 'Enregistrement…' : isEdit ? 'Mettre à jour la ligne' : 'Créer la ligne'}
        </Button>
      </div>
    </div>
  );
}
