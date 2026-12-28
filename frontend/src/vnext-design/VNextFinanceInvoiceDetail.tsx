import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  Loader2,
  Send,
} from 'lucide-react';

import { API_URL } from '../api';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PrintButton, PrintFooter, PrintHeader } from '@/components/print/PrintDocument';
import { getErrorMessage } from '@/lib/apiFeedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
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

interface InvoiceLineItem {
  id: string;
  chargeType: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  sourceAmountCents?: number | null;
  currency?: string;
  shipmentId?: string;
  freightClass?: string;
}

interface Payment {
  id: string;
  amountCents: number;
  currency?: string;
  paymentMethod?: string;
  referenceNumber?: string;
  receivedDate: string;
  notes?: string;
}

interface InvoiceTransportSnapshot {
  shipmentReference: string;
  proNumber: string | null;
  tractorPlate: string | null;
  trailerPlate: string | null;
  segments: Array<{
    date: string | null;
    from: string;
    to: string;
    distanceKm: number | null;
  }>;
}

interface InvoiceData {
  id: string;
  invoiceNumber: string;
  status: string;
  customer: { id: string; name: string; billingEmail?: string; contactEmail?: string };
  subtotalCents: number;
  taxCents: number;
  taxRate?: number | string | null;
  exchangeRate?: number | string | null;
  sourceSubtotalCents?: number | null;
  sourceCurrency?: string | null;
  transportSnapshot?: InvoiceTransportSnapshot[] | null;
  withholdingCents?: number;
  customerType?: string | null;
  serviceNature?: string | null;
  rasVatRate?: number | string | null;
  rasVatCents?: number;
  rasIsRate?: number | string | null;
  rasIsCents?: number;
  netToPayCents?: number | null;
  vatCapturedCents?: number;
  vatDeferredCents?: number;
  paymentConfirmedAt?: string | null;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  currency: string;
  paymentTermsDays: number;
  issueDate: string;
  dueDate: string;
  sentAt?: string;
  paidAt?: string;
  notes?: string;
  internalNotes?: string;
  lineItems: InvoiceLineItem[];
  payments: Payment[];
}

function formatMoney(cents: number, currency?: string | null): string {
  const amount = (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${amount} ${currency}` : amount;
}
function formatDate(d?: string): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' });
}

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info' | 'muted';

function statusVariant(s: string): BadgeVariant {
  const m: Record<string, BadgeVariant> = {
    draft: 'secondary',
    approved: 'info',
    sent: 'default',
    partial_paid: 'warning',
    paid: 'success',
    overdue: 'destructive',
    void: 'secondary',
    disputed: 'destructive',
  };
  return m[s] || 'secondary';
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  approved: 'Approuvée',
  sent: 'Envoyée',
  partial_paid: 'Partiellement payée',
  paid: 'Payée',
  overdue: 'En retard',
  void: 'Annulée',
  disputed: 'Contestée',
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] || status.replace(/_/g, ' ');
}

export default function VNextFinanceInvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('ach');
  const [paymentRef, setPaymentRef] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [showSettlement, setShowSettlement] = useState(false);
  const [settlementAmount, setSettlementAmount] = useState('');
  const [voidOpen, setVoidOpen] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/v1/invoices/${id}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setInvoice(json.data);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [id]);

  const doAction = async (action: string, body?: any): Promise<boolean> => {
    setActionLoading(action);
    try {
      const res = await fetch(`${API_URL}/api/v1/invoices/${id}/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : '{}',
      });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      await load();
      return true;
    } catch (e: any) {
      toast.error(getErrorMessage(e, 'Action impossible sur la facture'));
      return false;
    } finally { setActionLoading(''); }
  };

  const recordPayment = async () => {
    const cents = Math.round(parseFloat(paymentAmount) * 100);
    if (!cents || cents <= 0) { toast.error('Saisissez un montant valide.'); return; }
    const ok = await doAction('payments', { amountCents: cents, paymentMethod, referenceNumber: paymentRef || undefined });
    if (!ok) return;
    setShowPayment(false);
    setPaymentAmount('');
    setPaymentRef('');
  };

  const confirmSettlement = async () => {
    const cents = Math.round(parseFloat(settlementAmount) * 100);
    if (!cents || cents < 0) { toast.error('Saisissez le montant reçu.'); return; }
    const ok = await doAction('confirm-settlement', { amountCents: cents, paymentMethod: 'wire' });
    if (!ok) return;
    setShowSettlement(false);
    setSettlementAmount('');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
        <h3 className="text-lg font-medium">Chargement...</h3>
      </div>
    );
  }
  if (error || !invoice) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <CircleAlert className="h-5 w-5" />
        {error || 'Facture introuvable.'}
      </div>
    );
  }

  const i = invoice;
  const isPastDue = new Date(i.dueDate) < new Date() && !['paid', 'void'].includes(i.status);
  const hasCurrencyConversion = !!i.sourceCurrency && i.sourceCurrency !== i.currency;
  const transportSegments = (i.transportSnapshot || []).flatMap((trip) =>
    trip.segments.map((segment, index) => ({
      ...segment,
      key: `${trip.shipmentReference}-${index}`,
      shipmentReference: trip.shipmentReference,
      proNumber: trip.proNumber,
      tractorPlate: trip.tractorPlate,
      trailerPlate: trip.trailerPlate,
    })),
  );
  const exchangeRateLabel = i.exchangeRate != null && i.sourceCurrency
    ? `1 ${i.sourceCurrency} = ${Number(i.exchangeRate).toLocaleString('fr-FR', { maximumFractionDigits: 6 })} ${i.currency}`
    : null;

  return (
    <div className="space-y-6 print:space-y-0">
      <div className="flex items-center gap-2 text-sm print:hidden">
        <Button variant="ghost" size="sm" onClick={() => navigate('/finance/invoices')}>
          <ArrowLeft className="h-4 w-4" /> Factures
        </Button>
        <span className="text-muted-foreground">/ {i.invoiceNumber}</span>
      </div>

      <PrintHeader
        title="Facture"
        reference={i.invoiceNumber}
        subtitle="Facture client"
        meta={[
          { label: 'Client', value: i.customer.name },
          { label: 'Date d’émission', value: formatDate(i.issueDate) },
          { label: 'Échéance', value: formatDate(i.dueDate) },
          { label: 'Statut', value: statusLabel(i.status) },
          { label: 'Devise', value: i.currency },
          ...(hasCurrencyConversion && i.sourceCurrency && i.sourceSubtotalCents != null
            ? [{ label: 'Montant source', value: formatMoney(i.sourceSubtotalCents, i.sourceCurrency) }]
            : []),
          ...(exchangeRateLabel ? [{ label: 'Conversion', value: exchangeRateLabel }]
            : []),
          { label: 'Conditions', value: `Net ${i.paymentTermsDays}` },
        ]}
      />

      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{i.invoiceNumber}</h1>
          <div className="mt-2 flex items-center gap-2">
            <Badge variant={statusVariant(i.status)}>{statusLabel(i.status)}</Badge>
            {isPastDue && <Badge variant="destructive">En retard</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrintButton label="Imprimer" />
          {i.status === 'draft' && (
            <Button size="sm" onClick={() => doAction('approve')} disabled={!!actionLoading}>
              {actionLoading === 'approve' ? 'Approbation…' : 'Approuver'}
            </Button>
          )}
          {['draft', 'approved'].includes(i.status) && (
            <Button size="sm" onClick={() => doAction('send')} disabled={!!actionLoading}>
              <Send className="h-4 w-4" />
              {actionLoading === 'send' ? 'Envoi…' : 'Envoyer'}
            </Button>
          )}
          {['sent', 'partial_paid', 'overdue'].includes(i.status) && (
            <Button size="sm" variant="default" onClick={() => setShowPayment(!showPayment)}>
              <CreditCard className="h-4 w-4" /> Enregistrer un paiement
            </Button>
          )}
          {['sent', 'partial_paid', 'overdue'].includes(i.status) && (
            <Button size="sm" variant="outline" onClick={() => setShowSettlement(!showSettlement)}>
              <CheckCircle2 className="h-4 w-4" /> Confirmer le règlement
            </Button>
          )}
          {i.paidCents === 0 && !['void', 'paid'].includes(i.status) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setVoidOpen(true)}
              disabled={!!actionLoading}
            >
              Annuler la facture
            </Button>
          )}
        </div>
      </div>

      {showPayment && (
        <Card className="print:hidden">
          <CardContent className="p-5">
            <h3 className="mb-4 text-base font-semibold">Enregistrer un paiement</h3>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="payment-amount">Montant ({i.currency})</Label>
                <Input
                  id="payment-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={i.balanceCents / 100}
                  value={paymentAmount}
                  onChange={e => setPaymentAmount(e.target.value)}
                  placeholder={`Max ${(i.balanceCents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}`}
                  className="w-[180px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mode</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ach">Virement</SelectItem>
                    <SelectItem value="wire">Transfert bancaire</SelectItem>
                    <SelectItem value="check">Chèque</SelectItem>
                    <SelectItem value="credit_card">Carte bancaire</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="payment-ref">Référence</Label>
                <Input
                  id="payment-ref"
                  value={paymentRef}
                  onChange={e => setPaymentRef(e.target.value)}
                  placeholder="N° chèque, référence virement..."
                  className="w-[200px]"
                />
              </div>
              <Button onClick={recordPayment} disabled={!!actionLoading}>
                {actionLoading === 'payments' ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
              <Button variant="ghost" onClick={() => setShowPayment(false)}>Annuler</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {showSettlement && (
        <Card className="print:hidden">
          <CardContent className="p-5">
            <h3 className="mb-2 text-base font-semibold">Confirmer le règlement client</h3>
            <p className="mb-4 text-sm text-muted-foreground">
              Enregistre le montant reçu et applique la retenue à la source : RAS TVA 75 % si l’attestation de
              régularité fiscale est valide, sinon 100 % ; RAS IS 5 % pour honoraires, commissions et prestations
              intellectuelles ou techniques. La TVA retenue devient un crédit.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="settlement-amount">Montant reçu ({i.currency})</Label>
                <Input
                  id="settlement-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={settlementAmount}
                  onChange={e => setSettlementAmount(e.target.value)}
                  className="w-[180px]"
                />
              </div>
              <Button onClick={confirmSettlement} disabled={!!actionLoading}>
                {actionLoading === 'confirm-settlement' ? 'Confirmation…' : 'Confirmer'}
              </Button>
              <Button variant="ghost" onClick={() => setShowSettlement(false)}>Annuler</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] print:block print:space-y-4">
        <div className="space-y-6 print:space-y-4">
          {transportSegments.length > 0 && (
            <Card className="overflow-hidden print-avoid-break">
              <div className="p-5">
                <h2 className="text-lg font-semibold">Trajets et étapes facturés</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Kilométrage réel saisi sur les étapes du voyage et figé à la création de la facture.
                </p>
              </div>
              <Separator />
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Trajet</TableHead>
                      <TableHead>Tracteur</TableHead>
                      <TableHead>Remorque</TableHead>
                      <TableHead className="text-right">KM</TableHead>
                      <TableHead>Référence</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transportSegments.map((segment) => (
                      <TableRow key={segment.key}>
                        <TableCell className="whitespace-nowrap">{formatDate(segment.date || undefined)}</TableCell>
                        <TableCell className="min-w-[220px]">
                          <div className="text-xs text-muted-foreground">{segment.shipmentReference}</div>
                          <div>{segment.from || '—'} <span className="text-muted-foreground">→</span> {segment.to || '—'}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{segment.tractorPlate || '—'}</TableCell>
                        <TableCell className="font-mono text-xs">{segment.trailerPlate || '—'}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {segment.distanceKm == null ? '—' : segment.distanceKm.toLocaleString('fr-FR')}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{segment.proNumber || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}

          <Card className="print-avoid-break">
            <div className="flex items-center justify-between p-5">
              <h2 className="text-lg font-semibold">Lignes de facturation</h2>
            </div>
            <Separator />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Qté</TableHead>
                  {hasCurrencyConversion && (
                    <TableHead className="text-right">Source ({i.sourceCurrency})</TableHead>
                  )}
                  <TableHead className="text-right">Prix unitaire ({i.currency})</TableHead>
                  <TableHead className="text-right">Total ({i.currency})</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {i.lineItems.map(li => (
                  <TableRow key={li.id}>
                    <TableCell>
                      {li.description}
                      {li.freightClass && <span className="ml-1 text-sm text-muted-foreground">(Class {li.freightClass})</span>}
                    </TableCell>
                    <TableCell>
                      <Badge variant="muted">{li.chargeType.replace(/_/g, ' ')}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{li.quantity}</TableCell>
                    {hasCurrencyConversion && (
                      <TableCell className="text-right font-mono tabular-nums">
                        {li.sourceAmountCents != null ? formatMoney(li.sourceAmountCents, i.sourceCurrency) : '—'}
                      </TableCell>
                    )}
                    <TableCell className="text-right font-mono tabular-nums">{formatMoney(li.unitPriceCents, i.currency)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-medium">{formatMoney(li.totalCents, i.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="border-t p-5">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">Sous-total</span>
                  <span className="font-mono tabular-nums font-semibold">{formatMoney(i.subtotalCents, i.currency)}</span>
                </div>
                {hasCurrencyConversion && i.sourceSubtotalCents != null && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Total d’origine ({i.sourceCurrency})</span>
                    <span className="font-mono tabular-nums">{formatMoney(i.sourceSubtotalCents, i.sourceCurrency)}</span>
                  </div>
                )}
                {i.taxRate != null && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Taux de TVA</span>
                    <span>{Number(i.taxRate).toLocaleString('fr-FR')} %</span>
                  </div>
                )}
                {i.taxCents > 0 && (
                  <div className="flex justify-between">
                    <span>TVA</span>
                    <span className="font-mono tabular-nums">{formatMoney(i.taxCents, i.currency)}</span>
                  </div>
                )}
                {i.exchangeRate != null && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Taux de change</span>
                    <span>{exchangeRateLabel || Number(i.exchangeRate).toLocaleString('fr-FR', { maximumFractionDigits: 6 })}</span>
                  </div>
                )}
                {!!i.rasVatCents && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>RAS TVA ({Number(i.rasVatRate)} %)</span>
                    <span className="font-mono tabular-nums">-{formatMoney(i.rasVatCents, i.currency)}</span>
                  </div>
                )}
                {!!i.rasIsCents && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>RAS IS ({Number(i.rasIsRate)} % du HT)</span>
                    <span className="font-mono tabular-nums">-{formatMoney(i.rasIsCents, i.currency)}</span>
                  </div>
                )}
                {i.netToPayCents != null && (
                  <div className="flex justify-between">
                    <span className="font-semibold">Net à payer</span>
                    <span className="font-mono tabular-nums font-semibold">{formatMoney(i.netToPayCents, i.currency)}</span>
                  </div>
                )}
                {i.vatCapturedCents != null && i.vatDeferredCents != null && (i.vatCapturedCents > 0 || i.vatDeferredCents > 0) && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>TVA captée / en attente</span>
                    <span className="font-mono tabular-nums">{formatMoney(i.vatCapturedCents, i.currency)} / {formatMoney(i.vatDeferredCents, i.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base">
                  <span className="font-bold">Total TTC</span>
                  <span className="font-mono tabular-nums font-bold">{formatMoney(i.totalCents, i.currency)}</span>
                </div>
                {i.paidCents > 0 && (
                  <div className="flex justify-between text-success">
                    <span>Payé</span>
                    <span className="font-mono tabular-nums">-{formatMoney(i.paidCents, i.currency)}</span>
                  </div>
                )}
                <div className={cn('flex justify-between font-bold', i.balanceCents > 0 ? 'text-destructive' : 'text-success')}>
                  <span>Solde dû</span>
                  <span className="font-mono tabular-nums">{formatMoney(i.balanceCents, i.currency)}</span>
                </div>
              </div>
            </div>
          </Card>

          {i.payments.length > 0 && (
            <Card className="print-avoid-break">
              <div className="p-5">
                <h2 className="text-lg font-semibold">Historique des paiements</h2>
              </div>
              <Separator />
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Référence</TableHead>
                    <TableHead className="text-right">Montant</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {i.payments.map(p => (
                    <TableRow key={p.id}>
                      <TableCell>{formatDate(p.receivedDate)}</TableCell>
                      <TableCell>{p.paymentMethod ?? '-'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.referenceNumber ?? '-'}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums font-medium text-success">{formatMoney(p.amountCents, p.currency || i.currency)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.notes ?? ''}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start print:static">
          <Card className="print-avoid-break">
            <CardContent className="p-5">
              <h3 className="mb-4 text-base font-semibold">Détails de la facture</h3>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Client</dt>
                  <dd>{i.customer.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Date d’émission</dt>
                  <dd>{formatDate(i.issueDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Date d’échéance</dt>
                  <dd className={cn(isPastDue && 'text-destructive')}>{formatDate(i.dueDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Conditions de paiement</dt>
                  <dd>Net {i.paymentTermsDays}</dd>
                </div>
                {i.sentAt && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Envoyée le</dt>
                    <dd>{formatDate(i.sentAt)}</dd>
                  </div>
                )}
                {i.paidAt && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Payée le</dt>
                    <dd>{formatDate(i.paidAt)}</dd>
                  </div>
                )}
                {i.notes && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Notes</dt>
                    <dd>{i.notes}</dd>
                  </div>
                )}
                {i.internalNotes && (
                  <div className="print:hidden">
                    <dt className="text-xs text-muted-foreground">Notes internes</dt>
                    <dd className="italic">{i.internalNotes}</dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>
      <PrintFooter note={`Facture ${i.invoiceNumber}`} />

      <ConfirmDialog
        open={voidOpen}
        onOpenChange={setVoidOpen}
        title="Annuler cette facture ?"
        description={`La facture ${i.invoiceNumber} sera marquée annulée. Cette action est définitive.`}
        confirmLabel="Annuler la facture"
        cancelLabel="Retour"
        tone="destructive"
        loading={actionLoading === 'void'}
        onConfirm={async () => {
          const ok = await doAction('void', { reason: 'Annulée par l’utilisateur' });
          if (ok) setVoidOpen(false);
        }}
      />
    </div>
  );
}
