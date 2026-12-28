import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CircleAlert,
  Loader2,
  Receipt,
} from 'lucide-react';

import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { cn } from '@/lib/utils';

interface ReadyShipment {
  shipmentId: string;
  shipmentReference: string;
  customerId: string;
  customerName: string;
  totalRevenueCents: number | null;
  currency: string | null;
  currencyCodes: string[];
  hasMixedCurrencies: boolean;
  chargeCount: number;
  deliveredAt: string | null;
}

function formatMoney(cents: number, currency?: string | null): string {
  const amount = (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${amount} ${currency}` : amount;
}
function formatDate(d?: string | null): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function VNextFinanceCreateInvoice() {
  const navigate = useNavigate();
  const [shipments, setShipments] = useState<ReadyShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [customerFilter, setCustomerFilter] = useState('all');
  const [creating, setCreating] = useState(false);
  const [notes, setNotes] = useState('');
  const [invoiceCurrency, setInvoiceCurrency] = useState('');
  const [serviceNature, setServiceNature] = useState('transport');
  const [taxRate, setTaxRate] = useState('');
  const [exchangeRate, setExchangeRate] = useState('');
  const [currencyWarning, setCurrencyWarning] = useState('');


  useEffect(() => {
    fetch(`${API_URL}/api/v1/invoices/ready-to-invoice`)
      .then(r => r.json())
      .then(j => setShipments(j.data || []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const customers = [...new Map(shipments.map(s => [s.customerId, s.customerName])).entries()];

  const filtered = shipments.filter(s => customerFilter === 'all' || s.customerId === customerFilter);
  const selectableFiltered = filtered.filter(
    s => !s.hasMixedCurrencies && !!s.currency && s.currencyCodes?.length === 1,
  );
  const selectedShipments = shipments.filter(s => selected.has(s.shipmentId));
  const selectedCurrencies = [...new Set(selectedShipments.flatMap(s => s.currencyCodes || (s.currency ? [s.currency] : [])))].sort();
  const hasMixedSourceCurrency = selectedShipments.some(s => s.hasMixedCurrencies) || selectedCurrencies.length > 1;
  const sourceCurrency = hasMixedSourceCurrency ? null : selectedCurrencies[0] || null;
  const sourceSubtotalCents = hasMixedSourceCurrency || selectedShipments.some(s => s.totalRevenueCents == null)
    ? null
    : selectedShipments.reduce((sum, shipment) => sum + (shipment.totalRevenueCents || 0), 0);
  const targetCurrency = invoiceCurrency || sourceCurrency || '';
  const requiresExchangeRate = !!sourceCurrency && !!targetCurrency && sourceCurrency !== targetCurrency;
  const exchangeRateValue = Number(exchangeRate);
  const hasValidExchangeRate = !requiresExchangeRate || (Number.isFinite(exchangeRateValue) && exchangeRateValue > 0);
  const invoiceSubtotalCents = sourceSubtotalCents == null
    ? null
    : requiresExchangeRate
      ? hasValidExchangeRate ? Math.round(sourceSubtotalCents * exchangeRateValue) : null
      : sourceSubtotalCents;
  const taxCents = invoiceSubtotalCents == null
    ? 0
    : Math.round((invoiceSubtotalCents * (Number(taxRate) || 0)) / 100);
  const totalTtc = (invoiceSubtotalCents ?? 0) + taxCents;
  const selectedCustomers = [...new Set(selectedShipments.map(s => s.customerId))];
  const canCreate = selected.size > 0
    && selectedCustomers.length === 1
    && !hasMixedSourceCurrency
    && sourceSubtotalCents != null
    && sourceSubtotalCents > 0
    && hasValidExchangeRate;
  const invoiceCurrencyOptions = [...new Set([sourceCurrency, 'MAD', 'EUR', 'USD', 'XOF'].filter(Boolean) as string[])];

  const toggleSelect = (id: string) => {
    if (selected.has(id)) {
      setSelected(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setCurrencyWarning('');
      return;
    }

    const row = shipments.find(s => s.shipmentId === id);
    if (!row) return;
    if (row.hasMixedCurrencies || !row.currency || row.currencyCodes?.length !== 1) {
      setCurrencyWarning(`${row.shipmentReference} contient des frais dans plusieurs devises. Harmonisez ses frais avant de le facturer.`);
      return;
    }

    const currentCodes = new Set(selectedShipments.flatMap(s => s.currencyCodes || (s.currency ? [s.currency] : [])));
    if (currentCodes.size > 0 && !currentCodes.has(row.currency)) {
      setCurrencyWarning(`Une même facture ne peut pas additionner ${[...currentCodes][0]} et ${row.currency}. Sélectionnez des voyages dans une seule devise source.`);
      return;
    }

    setCurrencyWarning('');
    setSelected(prev => new Set(prev).add(id));
  };

  const selectAll = () => {
    const currencies = new Set(selectableFiltered.map(s => s.currency));
    if (filtered.some(s => s.hasMixedCurrencies || !s.currency || s.currencyCodes?.length !== 1) || currencies.size > 1) {
      setCurrencyWarning('La sélection contient plusieurs devises source. Filtrez ou sélectionnez les voyages d’une seule devise.');
      return;
    }
    if (selected.size === selectableFiltered.length) {
      setSelected(new Set());
      setCurrencyWarning('');
    } else {
      setSelected(new Set(selectableFiltered.map(s => s.shipmentId)));
      setCurrencyWarning('');
    }
  };

  const createInvoice = async () => {
    if (!canCreate) return;
    setCreating(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/invoices`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomers[0],
          shipmentIds: [...selected],
          notes: notes || undefined,
          taxRate: taxRate ? Number(taxRate) : undefined,
          serviceNature,
          currency: invoiceCurrency || undefined,
          exchangeRate: exchangeRate ? Number(exchangeRate) : undefined,

        }),
      });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      navigate(`/finance/invoices/${json.data.id}`);
    } catch (e: any) { alert(e.message); }
    finally { setCreating(false); }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
        <h3 className="text-lg font-medium">Chargement…</h3>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <CircleAlert className="h-5 w-5" />
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm">
        <Button variant="ghost" size="sm" onClick={() => navigate('/finance/invoices')}>
          <ArrowLeft className="h-4 w-4" /> Factures
        </Button>
        <span className="text-muted-foreground">/ Nouvelle facture</span>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Nouvelle facture</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sélectionnez des voyages livrés avec des frais validés à facturer</p>
        </div>
      </div>

      {shipments.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <Receipt className="h-10 w-10" />
          <h3 className="text-base font-medium">Aucun voyage prêt à facturer</h3>
          <p className="max-w-md text-sm">Un voyage est prêt à facturer lorsqu’il est livré et possède des frais de vente validés.</p>
        </div>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <Select
                value={customerFilter}
                onValueChange={v => {
                  setCustomerFilter(v);
                  setSelected(new Set());
                  setCurrencyWarning('');
                }}
              >
                <SelectTrigger className="w-[240px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les clients</SelectItem>
                  {customers.map(([id, name]) => (
                    <SelectItem key={id} value={id}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">{filtered.length} voyages prêts</span>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border border-input bg-background accent-primary"
                      checked={selectableFiltered.length > 0 && selectableFiltered.every(s => selected.has(s.shipmentId))}
                      disabled={selectableFiltered.length === 0}
                      onChange={selectAll}
                    />
                  </TableHead>
                  <TableHead>Voyage</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="text-right">Montant HT</TableHead>
                  <TableHead className="text-right">Frais</TableHead>
                  <TableHead>Livré le</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(s => (
                  <TableRow
                    key={s.shipmentId}
                    onClick={() => toggleSelect(s.shipmentId)}
                    className={cn(
                      s.hasMixedCurrencies ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                      selected.has(s.shipmentId) && 'bg-muted/50',
                    )}
                  >
                    <TableCell>
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border border-input bg-background accent-primary"
                        checked={selected.has(s.shipmentId)}
                        disabled={s.hasMixedCurrencies}
                        readOnly
                      />
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-sm font-semibold">{s.shipmentReference}</span>
                    </TableCell>
                    <TableCell>{s.customerName}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-medium">
                      {s.hasMixedCurrencies || s.totalRevenueCents == null
                        ? <Badge variant="warning">Devises mixtes</Badge>
                        : formatMoney(s.totalRevenueCents, s.currency)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{s.chargeCount}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(s.deliveredAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {currencyWarning && (
            <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning" role="alert">
              {currencyWarning}
            </p>
          )}

          {selected.size > 0 && (
            <Card>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <strong>{selected.size} voyage{selected.size > 1 ? 's' : ''} sélectionné{selected.size > 1 ? 's' : ''}</strong>
                    <span className="text-muted-foreground">|</span>
                    {sourceSubtotalCents != null && (
                      <strong className="text-lg font-mono tabular-nums">
                        {formatMoney(sourceSubtotalCents, sourceCurrency)}
                      </strong>
                    )}
                    {selectedCustomers.length > 1 && (
                      <Badge variant="destructive">Plusieurs clients - n’en sélectionner qu’un</Badge>
                    )}
                    {hasMixedSourceCurrency && (
                      <Badge variant="destructive">Devises source différentes : séparez les factures</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Devise de facturation</label>
                      <Select value={invoiceCurrency || 'source'} onValueChange={v => setInvoiceCurrency(v === 'source' ? '' : v)}>
                        <SelectTrigger className="w-[120px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="source">
                            Devise source{sourceCurrency ? ` (${sourceCurrency})` : ''}
                          </SelectItem>
                          {invoiceCurrencyOptions.map(currency => (
                            <SelectItem key={currency} value={currency}>{currency}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Nature de prestation</label>
                      <Select value={serviceNature} onValueChange={setServiceNature}>
                        <SelectTrigger className="w-[150px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="transport">Transport</SelectItem>
                          <SelectItem value="honoraires">Honoraires</SelectItem>
                          <SelectItem value="commission">Commission</SelectItem>
                          <SelectItem value="intellectuel">Prestation intellectuelle</SelectItem>
                          <SelectItem value="technique">Prestation technique</SelectItem>
                          <SelectItem value="autre">Autre</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">TVA (%)</label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        placeholder="ex. 20"
                        value={taxRate}
                        onChange={e => setTaxRate(e.target.value)}
                        className="w-[100px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">
                        {requiresExchangeRate && sourceCurrency
                          ? `1 ${sourceCurrency} = ? ${targetCurrency}`
                          : 'Taux de change (non requis)'}
                      </label>
                      <Input
                        type="number"
                        min="0.000001"
                        max="999999.999999"
                        step="0.000001"
                        placeholder="Ex. : 10.700000"
                        title="Taux de conversion de la devise source vers la devise de facturation"
                        value={exchangeRate}
                        onChange={e => setExchangeRate(e.target.value)}
                        disabled={!requiresExchangeRate}
                        className="w-[110px]"
                      />
                    </div>

                    <Input
                      placeholder="Note (facultatif)"
                      value={notes}
                      onChange={e => setNotes(e.target.value)}
                      className="w-[220px]"
                    />
                    <Button onClick={createInvoice} disabled={!canCreate || creating}>
                      <Receipt className="h-4 w-4" />
                      {creating ? 'Création…' : 'Créer la facture'}
                    </Button>
                  </div>
                </div>
                {requiresExchangeRate && !hasValidExchangeRate && (
                  <p className="mt-3 text-sm text-warning" role="alert">
                    Saisissez le taux {sourceCurrency} → {targetCurrency} pour calculer les montants dans la devise de facture.
                  </p>
                )}
                {invoiceSubtotalCents != null && sourceCurrency && targetCurrency && sourceCurrency !== targetCurrency && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Total source : {formatMoney(sourceSubtotalCents!, sourceCurrency)} · Total converti : {formatMoney(invoiceSubtotalCents, targetCurrency)}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {selected.size > 0 && (
            <div className="flex flex-wrap gap-6 rounded-md border border-border bg-card px-5 py-3 text-sm">
              <span>HT : <strong className="font-mono tabular-nums">{invoiceSubtotalCents == null ? '—' : formatMoney(invoiceSubtotalCents, targetCurrency)}</strong></span>
              <span>TVA : <strong className="font-mono tabular-nums">{formatMoney(taxCents, targetCurrency)}</strong></span>
              <span>TTC : <strong className="font-mono tabular-nums">{invoiceSubtotalCents == null ? '—' : formatMoney(totalTtc, targetCurrency)}</strong></span>
              <span className="text-muted-foreground">RAS TVA/IS calculée à la confirmation du règlement</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
