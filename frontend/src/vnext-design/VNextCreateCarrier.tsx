import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Building2,
  ChevronRight,
  CircleAlert,
  CreditCard,
  Hash,
  Loader2,
  MapPin,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
  User,
} from 'lucide-react';

import { API_URL } from '../api';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { getApiErrorMessage, getErrorMessage } from '@/lib/apiFeedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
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

const EQUIPMENT_TYPES = [
  { key: 'dryVan', label: 'Fourgon bâché' },
  { key: 'reefer', label: 'Frigorifique' },
  { key: 'flatbed', label: 'Plateau' },
  { key: 'tanker', label: 'Citerne' },
  { key: 'intermodal', label: 'Conteneur / intermodal' },
];

const SERVICE_MODES = [
  { key: 'FTL', label: 'FTL (lot complet)' },
  { key: 'LTL', label: 'LTL (groupage)' },
  { key: 'Both', label: 'Les deux' },
];

type LifecycleAction = 'archive' | 'unarchive' | 'delete';

export default function VNextCreateCarrier() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [name, setName] = useState('');
  const [mcNumber, setMcNumber] = useState('');
  const [dotNumber, setDotNumber] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address1, setAddress1] = useState('');
  const [address2, setAddress2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('MA');
  const [scacCode, setScacCode] = useState('');
  const [proNumberPrefix, setProNumberPrefix] = useState('');
  const [proNumberMinLength, setProNumberMinLength] = useState('');
  const [proNumberMaxLength, setProNumberMaxLength] = useState('');
  const [proNumberNumericOnly, setProNumberNumericOnly] = useState(false);
  const [equipment, setEquipment] = useState<Record<string, boolean>>({
    dryVan: false, reefer: false, flatbed: false, tanker: false, intermodal: false,
  });
  const [serviceMode, setServiceMode] = useState('FTL');
  const [insuranceAmount, setInsuranceAmount] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentTermsDays, setPaymentTermsDays] = useState('30');
  const [carrierCurrency, setCarrierCurrency] = useState('MAD');
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [archived, setArchived] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<LifecycleAction | null>(null);
  const { hasPermission } = useCurrentUser();
  const canWrite = hasPermission('carriers:write');
  const canDelete = hasPermission('carriers:delete');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetch(`${API_URL}/api/v1/carriers/${id}`)
      .then(r => {
        if (r.status === 404) { setNotFound(true); return null; }
        if (!r.ok) throw new Error('Impossible de charger le transporteur.');
        return r.json();
      })
      .then(json => {
        const c = json?.data;
        if (!c) return;
        setArchived(!!c.archived);
        setName(c.name || '');
        setMcNumber(c.mcNumber || '');
        setDotNumber(c.dotNumber || '');
        setContactName(c.contactName || '');
        setEmail(c.contactEmail || '');
        setPhone(c.contactPhone || '');
        setAddress1(c.address1 || '');
        setAddress2(c.address2 || '');
        setCity(c.city || '');
        setState(c.state || '');
        setPostalCode(c.postalCode || '');
        setCountry(c.country || 'MA');
        setScacCode(c.scacCode || '');
        setProNumberPrefix(c.proNumberPrefix || '');
        setProNumberMinLength(c.proNumberMinLength != null ? String(c.proNumberMinLength) : '');
        setProNumberMaxLength(c.proNumberMaxLength != null ? String(c.proNumberMaxLength) : '');
        setProNumberNumericOnly(!!c.proNumberNumericOnly);
        setPaymentTermsDays(c.paymentTermsDays ? String(c.paymentTermsDays) : '30');
        setCarrierCurrency(c.currency || 'MAD');
      })
      .catch(err => setSubmitError(getErrorMessage(err, 'Impossible de charger le transporteur.')))
      .finally(() => setLoading(false));
  }, [id]);

  const validate = (): string | null => {
    if (name.trim().length < 2) {
      return 'Le nom du transporteur est obligatoire (2 caractères minimum).';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'L’adresse e-mail du contact est invalide.';
    }
    const minLen = parseInt(proNumberMinLength, 10);
    const maxLen = parseInt(proNumberMaxLength, 10);
    if (Number.isFinite(minLen) && minLen > 0 && Number.isFinite(maxLen) && maxLen > 0 && minLen > maxLen) {
      return 'La longueur minimale du numéro PRO ne peut pas dépasser la longueur maximale.';
    }
    if (scacCode.trim() && !/^[A-Z0-9]{2,4}$/.test(scacCode.trim())) {
      return 'Le code SCAC doit contenir 2 à 4 lettres ou chiffres.';
    }
    return null;
  };

  const handleSubmit = async () => {
    setSubmitError('');
    const validationError = validate();
    if (validationError) {
      setSubmitError(validationError);
      toast.error(validationError);
      return;
    }
    setSubmitting(true);
    try {
      // Only send fields that have a value — blank optional fields (e.g. no
      // email) must be omitted, not sent as "" (which fails format validation).
      const raw: Record<string, any> = {
        mcNumber, dotNumber, contactName, contactEmail: email, contactPhone: phone,
        address1, address2, city, state, postalCode, country,
        currency: carrierCurrency,
        scacCode,
        proNumberPrefix,
        proNumberMinLength: (() => {
          const n = parseInt(proNumberMinLength, 10);
          return Number.isFinite(n) && n > 0 ? n : undefined;
        })(),
        proNumberMaxLength: (() => {
          const n = parseInt(proNumberMaxLength, 10);
          return Number.isFinite(n) && n > 0 ? n : undefined;
        })(),
        proNumberNumericOnly,
      };
      const body: any = { name: name.trim(), paymentTermsDays: parseInt(paymentTermsDays) || 30 };
      for (const [k, v] of Object.entries(raw)) {
        if (typeof v === 'string' ? v.trim() !== '' : v != null) body[k] = v;
      }
      const url = isEdit ? `${API_URL}/api/v1/carriers/${id}` : `${API_URL}/api/v1/carriers`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, isEdit
          ? 'La mise à jour du transporteur a échoué.'
          : 'La création du transporteur a échoué.'));
      }
      const newId = json.data?.id ?? id;
      const label = json.data?.name || name || newId?.slice(0, 8);
      if (isEdit) {
        toast.success(`Transporteur ${label} mis à jour.`);
      } else {
        toast.success(`Transporteur ${label} créé avec succès.`, {
          action: newId ? { label: 'Voir', onClick: () => navigate(`/carriers/${newId}/edit`) } : undefined,
        });
      }
      navigate('/carriers');
    } catch (err: any) {
      const message = getErrorMessage(err, 'L’enregistrement du transporteur a échoué.');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const lifecycleAction = async (verb: LifecycleAction) => {
    setSubmitError('');
    setActionBusy(true);
    try {
      const isDelete = verb === 'delete';
      const res = await fetch(`${API_URL}/api/v1/carriers/${id}${isDelete ? '' : `/${verb}`}`, {
        method: isDelete ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: isDelete ? undefined : '{}',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        const fallback = verb === 'delete'
          ? 'La suppression du transporteur a échoué.'
          : verb === 'archive'
            ? 'L’archivage du transporteur a échoué.'
            : 'La restauration du transporteur a échoué.';
        throw new Error(getApiErrorMessage(json, fallback));
      }
      toast.success(
        verb === 'delete'
          ? 'Transporteur supprimé.'
          : verb === 'archive'
            ? 'Transporteur archivé.'
            : 'Transporteur restauré.',
      );
      if (verb === 'unarchive') {
        setArchived(false);
      } else {
        navigate('/carriers');
      }
    } catch (err: any) {
      const message = getErrorMessage(err, 'L’action sur le transporteur a échoué.');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setActionBusy(false);
      setPendingAction(null);
    }
  };

  const confirmDialogCopy: Record<LifecycleAction, { title: string; description: string; confirmLabel: string; tone: 'default' | 'destructive' | 'warning' }> = {
    delete: {
      title: 'Supprimer ce transporteur ?',
      description: 'Cette action est définitive : le transporteur disparaîtra de toutes les vues. Règle de gestion : un transporteur affecté à des lignes ou utilisé par un portail ne peut pas être supprimé — archivez-le plutôt.',
      confirmLabel: 'Supprimer définitivement',
      tone: 'destructive',
    },
    archive: {
      title: 'Archiver ce transporteur ?',
      description: 'Il ne sera plus proposé pour de nouvelles opérations et ses utilisateurs portail ne pourront plus s’y connecter. Vous pourrez le restaurer à tout moment.',
      confirmLabel: 'Archiver',
      tone: 'warning',
    },
    unarchive: {
      title: 'Restaurer ce transporteur ?',
      description: 'Il redeviendra disponible pour les affectations et pour ses utilisateurs portail.',
      confirmLabel: 'Restaurer',
      tone: 'default',
    },
  };

  if (notFound) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center text-muted-foreground">
        <CircleAlert className="h-10 w-10 text-destructive" />
        <h2 className="text-xl font-semibold text-foreground">Transporteur introuvable</h2>
        <p>Ce transporteur a peut-être été supprimé.</p>
        <Button variant="outline" asChild><Link to="/carriers">Retour aux transporteurs</Link></Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const toggleEquipment = (key: string) => setEquipment(prev => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/carriers" className="hover:text-foreground">
          <ArrowLeft className="inline h-4 w-4" /> Transporteurs
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{isEdit ? 'Modifier le transporteur' : 'Nouveau transporteur'}</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{isEdit ? 'Modifier le transporteur' : 'Nouveau transporteur'}</h1>
        {isEdit && (canWrite || canDelete) && (
          <div className="flex items-center gap-2">
            {canWrite && (archived ? (
              <Button variant="outline" onClick={() => setPendingAction('unarchive')} disabled={actionBusy}>
                <ArchiveRestore className="h-4 w-4" /> Restaurer
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setPendingAction('archive')} disabled={actionBusy}>
                <Archive className="h-4 w-4" /> Archiver
              </Button>
            ))}
            {canDelete && (
              <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setPendingAction('delete')} disabled={actionBusy}>
                <Trash2 className="h-4 w-4" /> Supprimer
              </Button>
            )}
          </div>
        )}
      </div>

      {archived && (
        <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
          <Archive className="h-4 w-4" />
          Ce transporteur est archivé. Il ne peut plus être sélectionné pour de nouvelles opérations ni utilisé par ses utilisateurs portail tant qu’il n’est pas restauré.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Informations sur l’entreprise
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 md:col-span-3">
            <Label>Nom <span className="text-destructive">*</span></Label>
            <Input type="text" placeholder="Nom du transporteur" value={name} onChange={e => setName(e.target.value)} required aria-required />
            <p className="text-xs text-muted-foreground">Le nom est le seul champ obligatoire. Tous les autres sont facultatifs.</p>
          </div>
          <div className="space-y-2">
            <Label>Code SCAC</Label>
            <Input
              type="text"
              placeholder="ex. CNT"
              maxLength={4}
              value={scacCode}
              onChange={e => setScacCode(e.target.value.toUpperCase())}
            />
            <p className="text-xs text-muted-foreground">
              Code alpha transporteur standard — requis pour les échanges EDI 204/214/210 avec ce transporteur.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-primary" />
            Format du numéro PRO
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Préfixe</Label>
            <Input type="text" placeholder="ex. RPL-" value={proNumberPrefix} onChange={e => setProNumberPrefix(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              Pré-remplit le champ numéro PRO lorsqu’un voyage est affecté à ce transporteur.
            </p>
          </div>
          <div className="space-y-2">
            <Label>Longueur minimale habituelle</Label>
            <Input type="number" min={1} placeholder="ex. 7" value={proNumberMinLength} onChange={e => setProNumberMinLength(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Longueur maximale habituelle</Label>
            <Input type="number" min={1} placeholder="ex. 10" value={proNumberMaxLength} onChange={e => setProNumberMaxLength(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={proNumberNumericOnly}
                onChange={e => setProNumberNumericOnly(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Chiffres uniquement
            </label>
            <p className="text-xs text-muted-foreground">
              Affiché comme avertissement, non bloquant — un numéro PRO non conforme peut tout de même être enregistré.
            </p>
          </div>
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
            <Label>E-mail</Label>
            <Input type="email" placeholder="email@exemple.ma" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Téléphone</Label>
            <Input type="tel" placeholder="+212 6 00 00 00 00" value={phone} onChange={e => setPhone(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Adresse
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>Adresse 1</Label>
            <Input type="text" placeholder="Numéro et rue" value={address1} onChange={e => setAddress1(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Adresse 2</Label>
            <Input type="text" placeholder="Appartement, étage, zone industrielle…" value={address2} onChange={e => setAddress2(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Ville</Label>
            <Input type="text" placeholder="Ville" value={city} onChange={e => setCity(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Région / Province</Label>
            <Input type="text" placeholder="Région / Province" value={state} onChange={e => setState(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Code postal</Label>
            <Input type="text" placeholder="20000" value={postalCode} onChange={e => setPostalCode(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Pays</Label>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MA">Maroc</SelectItem>
                <SelectItem value="ES">Espagne</SelectItem>
                <SelectItem value="FR">France</SelectItem>
                <SelectItem value="BE">Belgique</SelectItem>
                <SelectItem value="NL">Pays-Bas</SelectItem>
                <SelectItem value="IT">Italie</SelectItem>
                <SelectItem value="PT">Portugal</SelectItem>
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
            <Truck className="h-4 w-4 text-primary" />
            Équipement et capacités
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Types d’équipement</Label>
            <div className="mt-2 flex flex-wrap gap-4">
              {EQUIPMENT_TYPES.map(eq => (
                <label key={eq.key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={equipment[eq.key]}
                    onChange={() => toggleEquipment(eq.key)}
                    className="h-4 w-4 rounded border border-input bg-background accent-primary"
                  />
                  {eq.label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label>Mode de service</Label>
            <div className="mt-2 flex flex-wrap gap-4">
              {SERVICE_MODES.map(mode => (
                <label key={mode.key} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="serviceMode"
                    value={mode.key}
                    checked={serviceMode === mode.key}
                    onChange={e => setServiceMode(e.target.value)}
                    className="h-4 w-4 border border-input bg-background accent-primary"
                  />
                  {mode.label}
                </label>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            Conditions de paiement
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Délai de paiement (jours)</Label>
            <Select value={paymentTermsDays} onValueChange={setPaymentTermsDays}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="15">15 jours</SelectItem>
                <SelectItem value="30">30 jours</SelectItem>
                <SelectItem value="45">45 jours</SelectItem>
                <SelectItem value="60">60 jours</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Devise</Label>
            <Select value={carrierCurrency} onValueChange={setCarrierCurrency}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MAD">MAD</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="GBP">GBP</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Assurance
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Montant de l’assurance</Label>
            <Input type="number" placeholder="1000000" value={insuranceAmount} onChange={e => setInsuranceAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Date d’expiration</Label>
            <DatePicker type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Notes</Label>
            <textarea
              rows={3}
              placeholder="Notes complémentaires sur l’assurance…"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>
        </CardContent>
      </Card>

      {submitError && (
        <div role="alert" className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="h-5 w-5" />
          {submitError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" asChild>
          <Link to="/carriers">Annuler</Link>
        </Button>
        <Button variant="gradient" onClick={handleSubmit} disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {submitting ? 'Enregistrement…' : isEdit ? 'Mettre à jour le transporteur' : 'Enregistrer le transporteur'}
        </Button>
      </div>

      {pendingAction && (
        <ConfirmDialog
          open={!!pendingAction}
          onOpenChange={open => { if (!open) setPendingAction(null); }}
          title={confirmDialogCopy[pendingAction].title}
          description={confirmDialogCopy[pendingAction].description}
          confirmLabel={confirmDialogCopy[pendingAction].confirmLabel}
          tone={confirmDialogCopy[pendingAction].tone}
          loading={actionBusy}
          onConfirm={() => lifecycleAction(pendingAction)}
        />
      )}
    </div>
  );
}
