import React, { useState, useEffect } from 'react';
import { Loader2, Palette, Save, Upload, Image as ImageIcon, Key } from 'lucide-react';

import { BRAND } from '@open-tms/shared';
import { API_URL } from '../api';
import { useTheme } from '../ThemeProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const THEME_KEYS = [
  { key: 'primary', label: 'Couleur principale' },
  { key: 'on-primary', label: 'Texte sur couleur principale' },
  { key: 'secondary', label: 'Couleur secondaire' },
  { key: 'on-secondary', label: 'Texte sur couleur secondaire' },
  { key: 'background', label: 'Fond de page' },
  { key: 'on-background', label: 'Texte du fond de page' },
  { key: 'surface', label: 'Fond des cartes' },
  { key: 'on-surface', label: 'Texte des cartes' },
  { key: 'surface-container', label: 'Fond des zones secondaires' },
  { key: 'outline', label: 'Contour' },
  { key: 'outline-variant', label: 'Contour des champs' },
  { key: 'error', label: 'Erreur' },
  { key: 'success', label: 'Succès' },
  { key: 'warning', label: 'Avertissement' },
  { key: 'info', label: 'Information' },
];

interface ThemeData {
  themeConfig: Record<string, string> | null;
  systemName: string;
  themeUpdatedAt: string | null;
  hasLogo: boolean;
}

interface CompanyLegalSettings {
  companyLotAddress?: string | null;
  companyLotCity?: string | null;
  companyGsmNumbers?: string | null;
  companyRcNumber?: string | null;
  companyIfNumber?: string | null;
  companyCnssNumber?: string | null;
  companyIceNumber?: string | null;
  companyPatenteNumber?: string | null;
  companyCapital?: string | null;
}

const EMPTY_COMPANY: CompanyLegalSettings = {
  companyLotAddress: '',
  companyLotCity: '',
  companyGsmNumbers: '',
  companyRcNumber: '',
  companyIfNumber: '',
  companyCnssNumber: '',
  companyIceNumber: '',
  companyPatenteNumber: '',
  companyCapital: '',
};

const COMPANY_FIELDS: Array<{ key: keyof CompanyLegalSettings; label: string; placeholder?: string; full?: boolean }> = [
  { key: 'companyLotAddress', label: 'Adresse', placeholder: 'Lot, rue, quartier, ville', full: true },
  { key: 'companyLotCity', label: 'Ville', placeholder: 'Casablanca' },
  { key: 'companyGsmNumbers', label: 'Téléphone', placeholder: '+212 5 22 00 00 00' },
  { key: 'companyRcNumber', label: 'RC', placeholder: 'Registre de commerce' },
  { key: 'companyIfNumber', label: 'IF', placeholder: 'Identifiant fiscal' },
  { key: 'companyCnssNumber', label: 'CNSS', placeholder: 'Numéro CNSS' },
  { key: 'companyIceNumber', label: 'ICE', placeholder: 'Identifiant commun entreprise' },
  { key: 'companyPatenteNumber', label: 'Patente', placeholder: 'Numéro de patente' },
  { key: 'companyCapital', label: 'Capital', placeholder: 'Ex. 1 000 000 MAD' },
];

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

export default function VNextThemeSettings() {
  const { reloadTheme, systemName } = useTheme();
  const [loading, setLoading] = useState(true);
  const [orgName, setOrgName] = useState('');
  const [themeColors, setThemeColors] = useState<Record<string, string>>({});
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [themeUpdatedAt, setThemeUpdatedAt] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [savingColors, setSavingColors] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [company, setCompany] = useState<CompanyLegalSettings>(EMPTY_COMPANY);
  const [savingCompany, setSavingCompany] = useState(false);

  useEffect(() => {
    loadTheme();
    loadCompanySettings();
  }, []);

  function authHeaders(): HeadersInit {
    const token = localStorage.getItem('auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function loadCompanySettings() {
    try {
      const res = await fetch(`${API_URL}/api/v1/organization/settings`, { headers: authHeaders() });
      if (!res.ok) return;
      const json = await res.json();
      const data = json.data || {};
      setCompany({
        companyLotAddress: data.companyLotAddress || '',
        companyLotCity: data.companyLotCity || '',
        companyGsmNumbers: data.companyGsmNumbers || '',
        companyRcNumber: data.companyRcNumber || '',
        companyIfNumber: data.companyIfNumber || '',
        companyCnssNumber: data.companyCnssNumber || '',
        companyIceNumber: data.companyIceNumber || '',
        companyPatenteNumber: data.companyPatenteNumber || '',
        companyCapital: data.companyCapital || '',
      });
    } catch {
      // Les champs restent vides ; le bloc facture masque les informations absentes.
    }
  }

  async function loadTheme() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/theme`);
      if (!res.ok) throw new Error('Échec du chargement de la configuration du thème');
      const json = await res.json();
      const data: ThemeData = json.data;
      setOrgName(data.systemName || BRAND.name);
      setThemeColors(data.themeConfig || {});
      setLogoUrl(data.hasLogo ? `${API_URL}/api/v1/theme/logo` : null);
      setThemeUpdatedAt(data.themeUpdatedAt || null);
    } catch (e: any) {
      setAlert({ type: 'error', message: e.message || 'Échec du chargement du thème' });
    } finally {
      setLoading(false);
    }
  }

  async function saveName() {
    setSavingName(true);
    setAlert(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/organization/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ name: orgName.trim() }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Échec de l’enregistrement du nom');
      }
      setAlert({ type: 'success', message: 'Nom du système enregistré.' });
      reloadTheme();
    } catch (e: any) {
      setAlert({ type: 'error', message: e.message || 'Échec de l’enregistrement du nom' });
    } finally {
      setSavingName(false);
    }
  }

  async function saveCompanySettings() {
    setSavingCompany(true);
    setAlert(null);
    try {
      const payload = Object.fromEntries(
        Object.entries(company).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
      );
      const res = await fetch(`${API_URL}/api/v1/organization/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Échec de l’enregistrement des informations légales');
      }
      setAlert({ type: 'success', message: 'Informations légales de facturation enregistrées.' });
      await loadCompanySettings();
    } catch (e: any) {
      setAlert({ type: 'error', message: e.message || 'Échec de l’enregistrement des informations légales' });
    } finally {
      setSavingCompany(false);
    }
  }

  async function saveColors() {
    setSavingColors(true);
    setAlert(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/theme`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ themeConfig: themeColors }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Échec de l’enregistrement des couleurs');
      }
      setAlert({ type: 'success', message: 'Couleurs du thème enregistrées.' });
      reloadTheme();
    } catch (e: any) {
      setAlert({ type: 'error', message: e.message || 'Échec de l’enregistrement des couleurs' });
    } finally {
      setSavingColors(false);
    }
  }

  async function uploadLogo(file: File) {
    setUploadingLogo(true);
    setAlert(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_URL}/api/v1/theme/logo`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Échec du téléversement du logo');
      }
      setAlert({ type: 'success', message: 'Logo téléversé avec succès.' });
      await loadTheme();
      reloadTheme();
    } catch (e: any) {
      setAlert({ type: 'error', message: e.message || 'Échec du téléversement du logo' });
    } finally {
      setUploadingLogo(false);
    }
  }

  function handleColorChange(key: string, value: string) {
    setThemeColors(prev => ({ ...prev, [key]: value }));
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Thème et marque</h1>
          <p className="mt-1 text-sm text-muted-foreground">Personnalisez l’apparence et les noms affichés dans votre système</p>
        </div>
      </div>

      {alert && (
        <Banner variant={alert.type} message={alert.message} onClose={() => setAlert(null)} />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Nom du système</CardTitle>
          <CardDescription>Le nom affiché dans toute l'application.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Nom de l'organisation</Label>
            <Input value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Entrez le nom de l'organisation" />
          </div>
          <div className="flex justify-end">
            <Button variant="gradient" onClick={saveName} disabled={savingName}>
              <Save className="h-4 w-4" />
              {savingName ? 'Enregistrement...' : 'Enregistrer le nom'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Informations légales de facturation</CardTitle>
          <CardDescription>
            Ces champs sont affichés dans l’en-tête et le pied de page des factures imprimées.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {COMPANY_FIELDS.map(field => (
              <div key={field.key} className={field.full ? 'space-y-2 sm:col-span-2' : 'space-y-2'}>
                <Label>{field.label}</Label>
                <Input
                  value={company[field.key] ?? ''}
                  placeholder={field.placeholder}
                  onChange={e => setCompany(prev => ({ ...prev, [field.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button variant="gradient" onClick={saveCompanySettings} disabled={savingCompany}>
              <Save className="h-4 w-4" />
              {savingCompany ? 'Enregistrement...' : 'Enregistrer les infos légales'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            Logo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {logoUrl && (
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">Logo actuel :</span>
              <img
                src={`${API_URL}/api/v1/theme/logo${themeUpdatedAt ? `?v=${encodeURIComponent(themeUpdatedAt)}` : ''}`}
                alt="Logo actuel"
                className="max-h-16 max-w-48 rounded-md border bg-background object-contain p-2"
              />
            </div>
          )}
          <div className="space-y-2">
            <Label>Téléverser un nouveau logo</Label>
            <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed border-input bg-background p-6 text-center text-sm text-muted-foreground hover:border-primary/40">
              <Upload className="h-8 w-8" />
              <span className="font-medium">{uploadingLogo ? 'Téléversement…' : 'Cliquez pour sélectionner un fichier logo'}</span>
              <span className="text-xs">SVG, PNG ou JPG (max 2 Mo)</span>
              <input
                type="file"
                accept="image/svg+xml,image/png,image/jpeg"
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) uploadLogo(file);
                }}
                disabled={uploadingLogo}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            Couleurs du thème
          </CardTitle>
          <CardDescription>
            Ces couleurs sont appliquées immédiatement à l’interface et enregistrées pour tous les utilisateurs de l’organisation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {THEME_KEYS.map(({ key, label }) => (
              <div key={key} className="space-y-2">
                <Label>{label}</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={themeColors[key] || '#000000'}
                    onChange={e => handleColorChange(key, e.target.value)}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
                  />
                  <Input
                    value={themeColors[key] || ''}
                    onChange={e => handleColorChange(key, e.target.value)}
                    placeholder="#000000"
                    className="flex-1"
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={loadTheme}>Réinitialiser</Button>
            <Button variant="gradient" onClick={saveColors} disabled={savingColors}>
              <Save className="h-4 w-4" />
              {savingColors ? 'Enregistrement...' : 'Enregistrer les couleurs'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Jeton API admin — pour tester sur mobile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Key className="h-4 w-4 text-primary" />
            Jeton API admin
          </CardTitle>
          <CardDescription>
            À utiliser dans curl ou depuis le mobile pour appeler l’API {systemName}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              id="api-token"
              readOnly
              value={localStorage.getItem('auth_token') || ''}
              className="flex-1 font-mono text-xs text-muted-foreground bg-background border border-input rounded-md px-3 py-2 select-all"
            />
            <button
              onClick={() => {
                const token = localStorage.getItem('auth_token');
                if (!token) return;
                navigator.clipboard.writeText(token);
                setAlert({ type: 'success', message: 'Jeton copié dans le presse-papiers' });
              }}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 text-sm font-medium"
            >
              Copier
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Exemple : <code className="block text-xs break-all bg-muted p-2 rounded">
{`curl -X POST ${window.location.origin}/api/v1/license/activate-demo -H "Authorization: Bearer <JETON>"`}
            </code>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
