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
  totalRevenueCents: number;
  chargeCount: number;
  deliveredAt: string | null;
}

function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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


  useEffect(() => {
    fetch(`${API_URL}/api/v1/invoices/ready-to-invoice`)
      .then(r => r.json())
      .then(j => setShipments(j.data || []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const customers = [...new Map(shipments.map(s => [s.customerId, s.customerName])).entries()];

  const filtered = shipments.filter(s => customerFilter === 'all' || s.customerId === customerFilter);

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map(s => s.shipmentId)));
    }
  };

  const selectedShipments = shipments.filter(s => selected.has(s.shipmentId));
  const totalRevenue = selectedShipments.reduce((s, sh) => s + sh.totalRevenueCents, 0);
  const taxCents = Math.round((totalRevenue * (Number(taxRate) || 0)) / 100);
  const totalTtc = totalRevenue + taxCents;


  const selectedCustomers = [...new Set(selectedShipments.map(s => s.customerId))];
  const canCreate = selected.size > 0 && selectedCustomers.length === 1;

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
                onValueChange={v => { setCustomerFilter(v); setSelected(new Set()); }}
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
                      checked={selected.size === filtered.length && filtered.length > 0}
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
                    className={cn('cursor-pointer', selected.has(s.shipmentId) && 'bg-muted/50')}
                  >
                    <TableCell>
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border border-input bg-background accent-primary"
                        checked={selected.has(s.shipmentId)}
                        readOnly
                      />
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-sm font-semibold">{s.shipmentReference}</span>
                    </TableCell>
                    <TableCell>{s.customerName}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-medium">{formatMoney(s.totalRevenueCents)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{s.chargeCount}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(s.deliveredAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {selected.size > 0 && (
            <Card>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <strong>{selected.size} voyage{selected.size > 1 ? 's' : ''} sélectionné{selected.size > 1 ? 's' : ''}</strong>
                    <span className="text-muted-foreground">|</span>
                    <strong className="text-lg font-mono tabular-nums">{formatMoney(totalRevenue)}</strong>
                    {selectedCustomers.length > 1 && (
                      <Badge variant="destructive">Plusieurs clients - n’en sélectionner qu’un</Badge>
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
                          <SelectItem value="source">Celle des frais</SelectItem>
                          <SelectItem value="MAD">MAD</SelectItem>
                          <SelectItem value="EUR">EUR</SelectItem>
                          <SelectItem value="USD">USD</SelectItem>
                          <SelectItem value="XOF">XOF</SelectItem>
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
                      <label className="text-xs text-muted-foreground">Taux de change</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.0001"
                        placeholder="1,0000"
                        title="Taux de la devise des frais vers la devise de facturation"
                        value={exchangeRate}
                        onChange={e => setExchangeRate(e.target.value)}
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
              </CardContent>
            </Card>
          )}

          {selected.size > 0 && (
            <div className="flex flex-wrap gap-6 rounded-md border border-border bg-card px-5 py-3 text-sm">
              <span>HT : <strong className="font-mono tabular-nums">{formatMoney(totalRevenue)}</strong></span>
              <span>TVA : <strong className="font-mono tabular-nums">{formatMoney(taxCents)}</strong></span>
              <span>TTC : <strong className="font-mono tabular-nums">{formatMoney(totalTtc)}</strong></span>
              <span className="text-muted-foreground">RAS TVA/IS calculée à la confirmation du règlement</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
