import React, { useState, useEffect } from 'react';
import {
  Building2,
  Briefcase,
  Bell,
  Plug,
  Palette,
  Save,
  Ruler,
  Gavel,
  MapPin,
  Thermometer,
  Loader2,
  ExternalLink,
  KeyRound,
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { BRAND } from '@open-tms/shared';
import { API_URL } from '../api';
import { useCurrentUser } from '../hooks/useCurrentUser';

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="h-4 w-4 rounded border border-input bg-background accent-primary"
      />
      {label}
    </label>
  );
}

function RadioGroup({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-4">
        {options.map(opt => (
          <label key={opt.value} className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="h-4 w-4 border border-input bg-background accent-primary"
            />
            {opt.label}
          </label>
        ))}
      </div>
    </div>
  );
}

function Banner({
  variant,
  message,
  onClose,
}: {
  variant: 'success' | 'error';
  message: string;
  onClose?: () => void;
}) {
  const tone =
    variant === 'success'
      ? 'border-success/30 bg-success/10 text-success'
      : 'border-destructive/30 bg-destructive/10 text-destructive';
  return (
    <div className={`flex items-start justify-between gap-3 rounded-md border p-3 text-sm ${tone}`}>
      <span>{message}</span>
      {onClose && (
        <button onClick={onClose} className="text-xs underline opacity-70 hover:opacity-100">
          Fermer
        </button>
      )}
    </div>
  );
}

function GeneralTab() {
  const [orgName, setOrgName] = useState('');
  const [weight, setWeight] = useState('kg');
  const [dimensions, setDimensions] = useState('cm');
  const [temperature, setTemperature] = useState('C');
  const [distance, setDistance] = useState('km');
  const [autoDeliverDocs, setAutoDeliverDocs] = useState(false);
  const [autoTenderEnabled, setAutoTenderEnabled] = useState(false);
  const [defaultGeofenceRadius, setDefaultGeofenceRadius] = useState(200);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ text: string; variant: 'success' | 'error' } | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/organization/settings`)
      .then(r => r.json())
      .then(json => {
        const s = json.data;
        if (s) {
          setOrgName(s.name || '');
          setWeight(s.weightUnit || 'kg');
          setDimensions(s.dimUnit || 'cm');
          setTemperature(s.temperatureUnit || 'C');
          setDistance(s.distanceUnit || 'km');
          setAutoDeliverDocs(s.autoDeliverShipmentDocs || false);
          setAutoTenderEnabled(s.autoTenderEnabled || false);
          setDefaultGeofenceRadius(s.defaultGeofenceRadiusMeters ?? 200);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/organization/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: orgName,
          weightUnit: weight,
          dimUnit: dimensions,
          temperatureUnit: temperature,
          distanceUnit: distance,
          autoDeliverShipmentDocs: autoDeliverDocs,
          autoTenderEnabled,
          defaultGeofenceRadiusMeters: defaultGeofenceRadius,
        }),
      });
      if (res.ok) setSaveMessage({ text: 'Paramètres enregistrés', variant: 'success' });
      else setSaveMessage({ text: "Échec de l'enregistrement", variant: 'error' });
    } catch {
      setSaveMessage({ text: "Échec de l'enregistrement", variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {saveMessage && (
        <Banner variant={saveMessage.variant} message={saveMessage.text} onClose={() => setSaveMessage(null)} />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Organisation
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Nom de l'entreprise</Label>
            <Input value={orgName} onChange={e => setOrgName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Secteur</Label>
            <Select defaultValue="logistics">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="logistics">Logistique</SelectItem>
                <SelectItem value="manufacturing">Fabrication</SelectItem>
                <SelectItem value="retail">Vente au détail</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Fuseau horaire</Label>
            <Select defaultValue="Africa/Casablanca">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="America/New_York">Amérique / New York (ET)</SelectItem>
                <SelectItem value="America/Chicago">Amérique / Chicago (CT)</SelectItem>
                <SelectItem value="America/Denver">Amérique / Denver (MT)</SelectItem>
                <SelectItem value="America/Los_Angeles">Amérique / Los Angeles (PT)</SelectItem>
                <SelectItem value="Africa/Casablanca">Afrique / Casablanca (WET)</SelectItem>
                <SelectItem value="Europe/Berlin">Europe / Berlin (CET)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Devise par défaut</Label>
            <Select defaultValue="MAD">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
<SelectItem value="MAD">MAD (Dirham marocain)</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="GBP">GBP</SelectItem>
                <SelectItem value="CAD">CAD</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ruler className="h-4 w-4 text-primary" />
            Unités de mesure
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <RadioGroup
            label="Poids"
            name="weight"
            value={weight}
            onChange={setWeight}
            options={[
              { value: 'kg', label: 'Kilograms (kg)' },
              { value: 'lb', label: 'Pounds (lb)' },
            ]}
          />
          <RadioGroup
            label="Dimensions"
            name="dimensions"
            value={dimensions}
            onChange={setDimensions}
            options={[
              { value: 'cm', label: 'Centimeters (cm)' },
              { value: 'in', label: 'Inches (in)' },
            ]}
          />
          <RadioGroup
            label="Température"
            name="temperature"
            value={temperature}
            onChange={setTemperature}
            options={[
              { value: 'C', label: 'Celsius (°C)' },
              { value: 'F', label: 'Fahrenheit (°F)' },
            ]}
          />
          <RadioGroup
            label="Distance"
            name="distance"
            value={distance}
            onChange={setDistance}
            options={[
              { value: 'km', label: 'Kilometers (km)' },
              { value: 'mi', label: 'Miles (mi)' },
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gavel className="h-4 w-4 text-primary" />
            Attribution des transporteurs
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Switch
            label="Attribution automatique pour les expéditions sans voie"
            checked={autoTenderEnabled}
            onChange={setAutoTenderEnabled}
          />
          <p className="ml-6 text-xs text-muted-foreground">
            Lorsqu'elle est activée, une offre de diffusion est automatiquement créée pour tous les transporteurs lorsqu'une expédition est créée sans voie ni affectation de transporteur.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Localisation et géorepérage
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Rayon de géorepérage par défaut (mètres)</Label>
            <Input
              type="number"
              value={String(defaultGeofenceRadius)}
              onChange={e => setDefaultGeofenceRadius(Number(e.target.value) || 200)}
            />
          </div>
          <p className="self-end text-xs text-muted-foreground">
            Rayon par défaut pour les critères d'arrivée dans le géorepérage lorsque de nouveaux emplacements sont créés automatiquement.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Thermometer className="h-4 w-4 text-primary" />
            Chaîne du froid et conformité
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Switch
            label="Livrer automatiquement les documents d'expédition aux clients à la fin"
            checked={autoDeliverDocs}
            onChange={setAutoDeliverDocs}
          />
          <p className="ml-6 text-xs text-muted-foreground">
            Lorsqu'elle est activée, les rapports de conformité de la chaîne du froid et autres documents d'expédition seront automatiquement envoyés au client lorsque l'expédition est livrée.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline">Annuler</Button>
        <Button variant="gradient" onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </Button>
      </div>
    </div>
  );
}

function NotificationsTab() {
  const [emailPrefs, setEmailPrefs] = useState({
    shipmentStatus: true,
    deliveryConfirmations: true,
    exceptionAlerts: true,
    dailyReport: false,
  });
  const [appPrefs, setAppPrefs] = useState({
    shipmentStatus: true,
    deliveryConfirmations: false,
    exceptionAlerts: true,
    dailyReport: false,
  });

  const toggleEmail = (key: keyof typeof emailPrefs) => setEmailPrefs(p => ({ ...p, [key]: !p[key] }));
  const toggleApp = (key: keyof typeof appPrefs) => setAppPrefs(p => ({ ...p, [key]: !p[key] }));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Notifications par e-mail</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Switch label="Changements de statut des envois" checked={emailPrefs.shipmentStatus} onChange={() => toggleEmail('shipmentStatus')} />
          <Switch label="Confirmations de livraison" checked={emailPrefs.deliveryConfirmations} onChange={() => toggleEmail('deliveryConfirmations')} />
          <Switch label="Alertes d'exception" checked={emailPrefs.exceptionAlerts} onChange={() => toggleEmail('exceptionAlerts')} />
          <Switch label="Rapport quotidien" checked={emailPrefs.dailyReport} onChange={() => toggleEmail('dailyReport')} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notifications dans l'application</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Switch label="Changements de statut des envois" checked={appPrefs.shipmentStatus} onChange={() => toggleApp('shipmentStatus')} />
          <Switch label="Confirmations de livraison" checked={appPrefs.deliveryConfirmations} onChange={() => toggleApp('deliveryConfirmations')} />
          <Switch label="Alertes d'exception" checked={appPrefs.exceptionAlerts} onChange={() => toggleApp('exceptionAlerts')} />
          <Switch label="Rapport quotidien" checked={appPrefs.dailyReport} onChange={() => toggleApp('dailyReport')} />
        </CardContent>
      </Card>
    </div>
  );
}

function IntegrationsTab() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Plug className="h-6 w-6" />
        </div>
        <p className="text-base font-semibold">Les intégrations sont gérées depuis l'application Intégrations</p>
        <a href="/integrations" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          Aller aux intégrations <ExternalLink className="h-3 w-3" />
        </a>
      </CardContent>
    </Card>
  );
}

function ThemeTab() {
  const [primaryColor, setPrimaryColor] = useState('#1976d2');

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            Branding
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Nom du système</Label>
            <Input defaultValue={BRAND.name} />
          </div>
          <div className="space-y-2">
            <Label>Couleur principale</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={primaryColor}
                onChange={e => setPrimaryColor(e.target.value)}
                className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
              />
              <Input value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} className="flex-1" />
            </div>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Logo</Label>
            <div className="flex flex-col items-center gap-2 rounded-md border-2 border-dashed border-input bg-background py-8 text-center text-sm text-muted-foreground">
              <span className="font-medium">Cliquez pour télécharger ou glissez-déposez</span>
              <span className="text-xs">SVG, PNG ou JPG (max 2 Mo)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline">Annuler</Button>
        <Button variant="gradient">
          <Save className="h-4 w-4" />
          Enregistrer le thème
        </Button>
      </div>
    </div>
  );
}

function BrokerageTab() {
  const [orgType, setOrgType] = useState('shipper');
  const [mcNumber, setMcNumber] = useState('');
  const [bondAmount, setBondAmount] = useState('');
  const [bondExpiration, setBondExpiration] = useState('');
  const [authorityStatus, setAuthorityStatus] = useState('active');
  const [marginAlertEnabled, setMarginAlertEnabled] = useState(false);
  const [minMarginPercent, setMinMarginPercent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ text: string; variant: 'success' | 'error' } | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/organization/settings`)
      .then(r => r.json())
      .then(json => {
        const s = json.data;
        if (s) {
          setOrgType(s.organizationType || 'shipper');
          setMcNumber(s.mcNumber || '');
          setBondAmount(s.bondAmountCents ? (s.bondAmountCents / 100).toFixed(2) : '');
          setBondExpiration(s.bondExpirationDate ? s.bondExpirationDate.split('T')[0] : '');
          setAuthorityStatus(s.operatingAuthorityStatus || 'active');
          setMarginAlertEnabled(s.marginAlertEnabled || false);
          setMinMarginPercent(s.minMarginPercent != null ? String(s.minMarginPercent) : '');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/organization/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationType: orgType,
          mcNumber: mcNumber || null,
          bondAmountCents: bondAmount ? Math.round(parseFloat(bondAmount) * 100) : null,
          bondExpirationDate: bondExpiration || null,
          operatingAuthorityStatus: authorityStatus || null,
          marginAlertEnabled,
          minMarginPercent: minMarginPercent ? parseFloat(minMarginPercent) : null,
        }),
      });
      if (res.ok) setSaveMessage({ text: 'Paramètres de courtage enregistrés', variant: 'success' });
      else setSaveMessage({ text: "Échec de l'enregistrement", variant: 'error' });
    } catch {
      setSaveMessage({ text: "Échec de l'enregistrement", variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isBroker = orgType === 'broker' || orgType === '3pl';

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Type d'organisation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2 md:max-w-sm">
            <Label>Type d'organisation</Label>
            <Select value={orgType} onValueChange={setOrgType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="shipper">Expéditeur</SelectItem>
                <SelectItem value="broker">Courtier</SelectItem>
                <SelectItem value="carrier">Transporteur</SelectItem>
                <SelectItem value="3pl">3PL</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            Cela détermine l'expérience utilisateur par défaut et les fonctionnalités disponibles. Les courtiers et les 3PL bénéficient du suivi des marges et des flux de travail spécifiques aux courtiers.
          </p>
        </CardContent>
      </Card>

      {isBroker && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Autorité et conformité</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Numéro MC</Label>
                <Input value={mcNumber} onChange={e => setMcNumber(e.target.value)} placeholder="ex. 123456" />
              </div>
              <div className="space-y-2">
                <Label>Statut de l'autorité opérationnelle</Label>
                <Select value={authorityStatus} onValueChange={setAuthorityStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending">En attente</SelectItem>
                    <SelectItem value="revoked">Révoqué</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Montant de la caution ($)</Label>
                <Input type="number" step="0.01" value={bondAmount} onChange={e => setBondAmount(e.target.value)} placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <Label>Expiration de la caution</Label>
                <DatePicker type="date" value={bondExpiration} onChange={e => setBondExpiration(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Alertes de marge</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Switch label="Activer les alertes de marge" checked={marginAlertEnabled} onChange={setMarginAlertEnabled} />
              <p className="text-xs text-muted-foreground">
                Lorsqu'elles sont activées, un problème est automatiquement créé lorsqu'une marge d'envoi tombe en dessous du seuil.
              </p>
              {marginAlertEnabled && (
                <div className="space-y-2 md:max-w-xs">
                  <Label>Marge minimale (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={minMarginPercent}
                    onChange={e => setMinMarginPercent(e.target.value)}
                    placeholder="ex. 10"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {saveMessage && (
        <Banner variant={saveMessage.variant} message={saveMessage.text} onClose={() => setSaveMessage(null)} />
      )}

      <div className="flex justify-end">
        <Button variant="gradient" onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? 'Enregistrement...' : 'Enregistrer les paramètres du courtage'}
        </Button>
      </div>
    </div>
  );
}

interface LicenseStatusView {
  status: string;
  allowsMutations: boolean;
  message: string;
  errorCode: string | null;
  plan: string | null;
  expiresAt: string | null;
  graceEndsAt: string | null;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function LicenseTab() {
  const { hasPermission } = useCurrentUser();
  const canActivate = hasPermission('license:write');
  const [view, setView] = useState<LicenseStatusView | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [activating, setActivating] = useState(false);
  const [message, setMessage] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const loadStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/license/status`);
      const json = await res.json();
      if (!res.ok || json.error) {
        setView(null);
        setMessage({ variant: 'error', text: json.error || 'Impossible de lire l’état de la licence.' });
      } else {
        setView(json.data as LicenseStatusView);
      }
    } catch {
      setMessage({ variant: 'error', text: 'Impossible de lire l’état de la licence.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const activate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    setActivating(true);
    setMessage(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/license/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setMessage({ variant: 'error', text: json.error || 'L’activation a échoué.' });
      } else {
        setView(json.data as LicenseStatusView);
        setCode('');
        setMessage({ variant: 'success', text: 'Licence activée. Les modifications sont de nouveau autorisées.' });
      }
    } catch {
      setMessage({ variant: 'error', text: 'Le serveur de licences est injoignable. Réessayez plus tard.' });
    } finally {
      setActivating(false);
    }
  };

  const statusTone = view?.allowsMutations
    ? 'border-success/30 bg-success/10 text-success'
    : 'border-destructive/30 bg-destructive/10 text-destructive';

  return (
    <div className="space-y-6">
      {message && (
        <Banner variant={message.variant} message={message.text} onClose={() => setMessage(null)} />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            Licence de l’installation
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement de l’état de la licence…
            </div>
          ) : view ? (
            <>
              <div className={`rounded-md border p-3 text-sm ${statusTone}`}>{view.message}</div>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">Statut</dt>
                  <dd className="font-medium">{view.status}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Formule</dt>
                  <dd className="font-medium">{view.plan ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Expiration</dt>
                  <dd className="font-medium">{formatDate(view.expiresAt)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">État de la licence indisponible.</p>
          )}
        </CardContent>
      </Card>

      {canActivate ? (
        <Card>
          <CardHeader>
            <CardTitle>Activer une licence</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={activate} className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="license-code">Code d’activation</Label>
                <Input
                  id="license-code"
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                />
                <p className="text-xs text-muted-foreground">
                  Saisissez le code à usage unique fourni avec votre licence. Chaque code ne peut
                  être utilisé que sur une seule installation.
                </p>
              </div>
              <Button type="submit" disabled={activating || !code.trim()}>
                {activating && <Loader2 className="h-4 w-4 animate-spin" />}
                Activer
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          Seul un administrateur peut activer une licence.
        </p>
      )}
    </div>
  );
}

export default function VNextSettings() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Paramètres</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gérez les préférences et les intégrations de votre organisation
          </p>
        </div>
      </div>

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general"><Building2 className="mr-1 h-4 w-4" />Général</TabsTrigger>
          <TabsTrigger value="brokerage"><Briefcase className="mr-1 h-4 w-4" />Courtage</TabsTrigger>
          <TabsTrigger value="notifications"><Bell className="mr-1 h-4 w-4" />Notifications</TabsTrigger>
          <TabsTrigger value="integrations"><Plug className="mr-1 h-4 w-4" />Intégrations</TabsTrigger>
          <TabsTrigger value="theme"><Palette className="mr-1 h-4 w-4" />Thème</TabsTrigger>
          <TabsTrigger value="license"><KeyRound className="mr-1 h-4 w-4" />Licence</TabsTrigger>
        </TabsList>
        <TabsContent value="general" className="mt-6"><GeneralTab /></TabsContent>
        <TabsContent value="brokerage" className="mt-6"><BrokerageTab /></TabsContent>
        <TabsContent value="notifications" className="mt-6"><NotificationsTab /></TabsContent>
        <TabsContent value="integrations" className="mt-6"><IntegrationsTab /></TabsContent>
        <TabsContent value="theme" className="mt-6"><ThemeTab /></TabsContent>
        <TabsContent value="license" className="mt-6"><LicenseTab /></TabsContent>
      </Tabs>
    </div>
  );
}
