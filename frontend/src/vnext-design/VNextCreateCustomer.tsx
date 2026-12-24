import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Archive,
  ArrowLeft,
  Building2,
  ChevronRight,
  CircleAlert,
  CreditCard,
  FileText,
  Loader2,
  Save,
  Settings2,
  User,
} from 'lucide-react';

import { API_URL } from '../api';
import { getApiErrorMessage, getErrorMessage } from '@/lib/apiFeedback';
import CustomerUserManagement from '../components/CustomerUserManagement';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export default function VNextCreateCustomer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('30');
  const [billingEmail, setBillingEmail] = useState('');
  const [currency, setCurrency] = useState('MAD');
  const [creditLimit, setCreditLimit] = useState('');
  const [invoiceConsolidation, setInvoiceConsolidation] = useState('per_shipment');
  const [autoInvoice, setAutoInvoice] = useState(false);
  const [taxId, setTaxId] = useState('');
  const [customerType, setCustomerType] = useState('company');
  const [withholdsVat, setWithholdsVat] = useState(false);
  const [annualRevenue, setAnnualRevenue] = useState('');
  const [taxCertificateValidUntil, setTaxCertificateValidUntil] = useState('');
  const [defaultMode, setDefaultMode] = useState('FTL');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetch(`${API_URL}/api/v1/customers/${id}`)
      .then(async r => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok || json.error) throw new Error(getApiErrorMessage(json, 'Impossible de charger le client.'));
        return json;
      })
      .then(json => {
        const c = json.data;
        if (!c) return;
        setCompanyName(c.name || '');
        setEmail(c.contactEmail || '');
        setBillingEmail(c.billingEmail || '');
        setCurrency(c.currency || 'USD');
        setCreditLimit(c.creditLimitCents ? String(c.creditLimitCents / 100) : '');
        setInvoiceConsolidation(c.invoiceConsolidation || 'per_shipment');
        setAutoInvoice(c.autoInvoice || false);
        setTaxId(c.taxId || '');
        setCustomerType(c.customerType || 'company');
        setWithholdsVat(Boolean(c.withholdsVat));
        setAnnualRevenue(c.annualRevenueMad ? String(c.annualRevenueMad) : '');
        setTaxCertificateValidUntil(c.taxCertificateValidUntil ? c.taxCertificateValidUntil.slice(0, 10) : '');
        setPaymentTerms(String(typeof c.paymentTermsDays === 'number' ? c.paymentTermsDays : 30));
      })
      .catch(err => setSubmitError(getErrorMessage(err, 'Impossible de charger le client.')))
      .finally(() => setLoading(false));
  }, [id]);

  const archiveCustomer = async () => {
    if (!id) return;
    setArchiving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/customers/${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'L’archivage du client a échoué.'));
      }
      toast.success('Client archivé.');
      navigate('/customers');
    } catch (err: any) {
      const message = getErrorMessage(err, 'L’archivage du client a échoué.');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setArchiving(false);
      setConfirmArchive(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitError('');
    setSubmitting(true);
    try {
      const parsedTerms = parseInt(paymentTerms, 10);
      const paymentTermsDays = Number.isFinite(parsedTerms) ? Math.min(60, Math.max(0, parsedTerms)) : 30;
      const body: any = {
        name: companyName,
        contactEmail: email,
        billingEmail: billingEmail || undefined,
        currency,
        paymentTermsDays,
        creditLimitCents: creditLimit ? Math.round(parseFloat(creditLimit) * 100) : undefined,
        invoiceConsolidation,
        autoInvoice,
        taxId: taxId || undefined,
        customerType,
        withholdsVat,
        annualRevenueMad: annualRevenue ? Math.round(parseFloat(annualRevenue)) : undefined,
        taxCertificateValidUntil: taxCertificateValidUntil || null,
      };
      const url = isEdit ? `${API_URL}/api/v1/customers/${id}` : `${API_URL}/api/v1/customers`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, isEdit
          ? 'La mise à jour du client a échoué.'
          : 'La création du client a échoué.'));
      }
      const newId = json.data?.id ?? id;
      const label = json.data?.name || companyName || newId?.slice(0, 8);
      if (isEdit) {
        toast.success(`Client ${label} mis à jour.`);
      } else {
        toast.success(`Client ${label} créé avec succès.`, {
          action: newId ? { label: 'Voir', onClick: () => navigate(`/customers/${newId}/edit`) } : undefined,
        });
      }
      navigate('/customers');
    } catch (err: any) {
      const message = getErrorMessage(err, 'L’enregistrement du client a échoué.');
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

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/customers" className="hover:text-foreground">
          <ArrowLeft className="inline h-4 w-4" /> Customers
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{isEdit ? 'Edit customer' : 'New customer'}</span>
      </div>

      <h1 className="text-3xl font-bold tracking-tight">{isEdit ? 'Edit customer' : 'New customer'}</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Company information
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Company name</Label>
            <Input type="text" placeholder="Company name" value={companyName} onChange={e => setCompanyName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Industry</Label>
            <Select value={industry} onValueChange={setIndustry}>
              <SelectTrigger>
                <SelectValue placeholder="Select industry..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Manufacturing">Manufacturing</SelectItem>
                <SelectItem value="Retail">Retail</SelectItem>
                <SelectItem value="Logistics">Logistics</SelectItem>
                <SelectItem value="Food &amp; Beverage">Food &amp; Beverage</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            Primary contact
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Contact name</Label>
            <Input type="text" placeholder="Full name" value={contactName} onChange={e => setContactName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Email</Label>
            <Input type="email" placeholder="email@example.com" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Phone</Label>
            <Input type="tel" placeholder="(555) 000-0000" value={phone} onChange={e => setPhone(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            Billing
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Délai de paiement</Label>
            <Select value={paymentTerms} onValueChange={setPaymentTerms}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Comptant (0 jour)</SelectItem>
                <SelectItem value="15">Net 15</SelectItem>
                <SelectItem value="30">Net 30</SelectItem>
                <SelectItem value="45">Net 45</SelectItem>
                <SelectItem value="60">Net 60 (plafond légal)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Loi 2026 : une facture est payable au plus tard 60 jours après sa création.
            </p>
          </div>
          <div className="space-y-2">
            <Label>Billing email</Label>
            <Input type="email" placeholder="billing@example.com" value={billingEmail} onChange={e => setBillingEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Currency</Label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MAD">MAD (dirham)</SelectItem>
                <SelectItem value="EUR">EUR (euro)</SelectItem>
                <SelectItem value="USD">USD (dollar)</SelectItem>
                <SelectItem value="GBP">GBP (livre)</SelectItem>
                <SelectItem value="XOF">XOF (franc CFA)</SelectItem>
                <SelectItem value="MRU">MRU (ouguiya)</SelectItem>
                <SelectItem value="CAD">CAD</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Plafond de crédit</Label>
            <Input type="number" min="0" step="100" placeholder="No limit" value={creditLimit} onChange={e => setCreditLimit(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Invoice consolidation</Label>
            <Select value={invoiceConsolidation} onValueChange={setInvoiceConsolidation}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="per_shipment">Per shipment</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Identifiant fiscal (ICE / IF)</Label>
            <Input type="text" placeholder="ex. 001234567000089" value={taxId} onChange={e => setTaxId(e.target.value)} />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoInvoice}
                onChange={e => setAutoInvoice(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Générer automatiquement les factures brouillon à la livraison
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            TVA et retenue à la source (RAS)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Type de client</Label>
            <Select value={customerType} onValueChange={setCustomerType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="individual">Particulier (personne physique)</SelectItem>
                <SelectItem value="company">Société (personne morale)</SelectItem>
                <SelectItem value="factory">Usine / industriel</SelectItem>
                <SelectItem value="other">Autre</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Attestation de régularité fiscale valide jusqu’au</Label>
            <Input type="date" value={taxCertificateValidUntil} onChange={e => setTaxCertificateValidUntil(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              Attestation valide : RAS TVA 75 %, sinon 100 %.
            </p>
          </div>
          <div className="space-y-2">
            <Label>Chiffre d’affaires annuel HT (DH)</Label>
            <Input type="number" min="0" step="1000" placeholder="ex. 600000000" value={annualRevenue} onChange={e => setAnnualRevenue(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              Seuils grand client : 500 M DH (2026), 350 M (2027), 200 M (2028).
            </p>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={withholdsVat}
                onChange={e => setWithholdsVat(e.target.checked)}
                className="h-4 w-4 rounded border border-input bg-background accent-primary"
              />
              Assujetti à la RAS TVA (banque, assurance, grand client)
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-primary" />
            Preferences
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Default mode</Label>
            <Select value={defaultMode} onValueChange={setDefaultMode}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FTL">FTL</SelectItem>
                <SelectItem value="LTL">LTL</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Notes</Label>
            <textarea
              rows={3}
              placeholder="Additional notes about this customer..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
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
            <Archive className="h-4 w-4" /> Archiver le client
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link to="/customers">Annuler</Link>
        </Button>
        <Button variant="gradient" onClick={handleSubmit} disabled={submitting}>
          <Save className="h-4 w-4" />
          {submitting ? 'Enregistrement…' : isEdit ? 'Mettre à jour le client' : 'Créer le client'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="Archiver ce client ?"
        description="Règle de gestion : le client sera retiré des listes actives et ne sera plus proposé pour les nouvelles opérations. Ses commandes et factures existantes sont conservées."
        confirmLabel="Archiver le client"
        tone="destructive"
        loading={archiving}
        onConfirm={archiveCustomer}
      />

      {isEdit && id && (
        <Card>
          <CardContent className="p-5">
            <CustomerUserManagement customerId={id} customerName={companyName} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
