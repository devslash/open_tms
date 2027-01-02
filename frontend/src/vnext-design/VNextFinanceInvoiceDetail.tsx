import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { PrintButton } from '@/components/print/PrintDocument';
import { useTheme } from '@/ThemeProvider';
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
  lineDate?: string | null;
  placeFrom?: string | null;
  placeTo?: string | null;
  trailerPlate?: string | null;
  distanceKm?: number | null;
  lineReference?: string | null;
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
  paymentTermsDays: number | null;
  issueDate: string;
  dueDate: string;
  sentAt?: string;
  paidAt?: string;
  notes?: string;
  internalNotes?: string;
  lineItems: InvoiceLineItem[];
  payments: Payment[];
  vatExemptionArticle?: string | null;
  totalInWords?: string | null;
  paymentMethod?: string | null;
  settlementDate?: string | null;
}

function formatMoney(cents: number | null | undefined, currency?: string | null): string {
  if (cents == null) return '—';
  const amount = (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${amount} ${currency}` : amount;
}

function formatDate(d?: string | null): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('fr-FR');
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

function matchVariant(s: string): BadgeVariant {
  const m: Record<string, BadgeVariant> = {
    matched: 'success',
    variance: 'warning',
    unmatched: 'destructive',
    pending: 'secondary',
    partial_match: 'warning',
    mismatch: 'destructive',
  };
  return m[s] || 'secondary';
}

function statusLabel(status: string): string {
  const m: Record<string, string> = {
    draft: 'Brouillon',
    approved: 'Approuvée',
    sent: 'Envoyée',
    partial_paid: 'Partiellement payée',
    paid: 'Payée',
    overdue: 'En retard',
    void: 'Annulée',
    disputed: 'Contestée',
  };
  return m[status] || status.replace(/_/g, ' ');
}

function paymentMethodLabel(method?: string | null): string {
  if (!method) return '—';
  const labels: Record<string, string> = {
    ach: 'Virement ACH',
    wire: 'Transfert bancaire',
    check: 'Chèque',
    credit_card: 'Carte bancaire',
    cash: 'Espèces',
  };
  return labels[method] ?? method.replace(/_/g, ' ');
}

function paymentTermsLabel(days?: number | null): string {
  if (days == null) return '—';
  if (days === 0) return 'Comptant';
  return `À ${days} jours`;
}

function rateSuffix(rate?: number | string | null): string {
  if (rate == null || rate === '') return '';
  const numeric = Number(rate);
  if (Number.isNaN(numeric)) return '';
  return ` (${numeric.toLocaleString('fr-FR')} %)`;
}

interface PrintOrgInfo {
  name?: string;
  address1?: string;
  address2?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  phone?: string;
  email?: string;
  rcNumber?: string;
  ifNumber?: string;
  cnssNumber?: string;
  iceNumber?: string;
  patenteNumber?: string;
  capital?: string;
}

interface TransportSegmentRow {
  key: string;
  date: string | null;
  from: string;
  to: string;
  distanceKm: number | null;
  shipmentReference: string;
  proNumber: string | null;
  tractorPlate: string | null;
  trailerPlate: string | null;
}

interface InvoicePrintSheetProps {
  invoice: InvoiceData;
  orgInfo?: PrintOrgInfo;
  transportSegments: TransportSegmentRow[];
  hasCurrencyConversion: boolean;
  exchangeRateLabel: string | null;
}

const PRINT_TH = 'border border-[#999] bg-[#eee] px-1.5 py-1 text-left font-bold';
const PRINT_TD = 'border border-[#999] px-1.5 py-1 align-top';
const PRINT_NUM = 'text-right tabular-nums';
const PRINT_SECTION_TITLE = 'mb-1 text-[10pt] font-bold uppercase tracking-wide';

/** Mise en page dédiée à l'impression : document A4 sobre, indépendant de l'écran. */
function InvoicePrintSheet({ invoice: i, orgInfo, transportSegments, hasCurrencyConversion, exchangeRateLabel }: InvoicePrintSheetProps) {
  const { systemName, logoUrl } = useTheme();
  const issuerName = orgInfo?.name || systemName;
  const country = orgInfo?.country === 'MA' ? 'Maroc' : orgInfo?.country;
  const issuerAddress = [
    orgInfo?.address1,
    orgInfo?.address2,
    [orgInfo?.postalCode, orgInfo?.city].filter(Boolean).join(' '),
    country,
  ].filter(Boolean).join(', ');
  const contact = [
    orgInfo?.phone && `Tél : ${orgInfo.phone}`,
    orgInfo?.email && `Email : ${orgInfo.email}`,
  ].filter(Boolean).join(' · ');
  const legal = [
    orgInfo?.rcNumber && `RC : ${orgInfo.rcNumber}`,
    orgInfo?.ifNumber && `IF : ${orgInfo.ifNumber}`,
    orgInfo?.cnssNumber && `CNSS : ${orgInfo.cnssNumber}`,
    orgInfo?.iceNumber && `ICE : ${orgInfo.iceNumber}`,
    orgInfo?.patenteNumber && `Patente : ${orgInfo.patenteNumber}`,
    orgInfo?.capital && `Capital : ${orgInfo.capital}`,
  ].filter(Boolean).join(' · ');
  const metaRows: Array<{ label: string; value: string }> = [
    { label: 'Date d’émission', value: formatDate(i.issueDate) },
    { label: 'Date d’échéance', value: formatDate(i.dueDate) },
    { label: 'Conditions de paiement', value: paymentTermsLabel(i.paymentTermsDays) },
    { label: 'Devise', value: i.currency },
    ...(exchangeRateLabel ? [{ label: 'Taux de change', value: exchangeRateLabel }] : []),
  ];
  const totalKm = transportSegments.reduce((sum, segment) => sum + (segment.distanceKm ?? 0), 0);
  const withholdingCents = (i.rasVatCents ?? 0) + (i.rasIsCents ?? 0);
  const netAfterWithholdingCents = i.netToPayCents ?? (i.totalCents - withholdingCents);
  const remainingCents = Math.max(0, netAfterWithholdingCents - i.paidCents);
  const calculationParts = [`${formatMoney(i.totalCents, i.currency)} TTC`];
  if (withholdingCents > 0) {
    calculationParts.push(`− ${formatMoney(withholdingCents, i.currency)} de retenue à la source`);
  }
  if (i.paidCents > 0) {
    calculationParts.push(`− ${formatMoney(i.paidCents, i.currency)} d’acompte`);
  }
  const showCalculationNote = withholdingCents > 0 || i.paidCents > 0;

  return (
    <div id="invoice-print-portal" className="invoice-print-sheet hidden print:block text-[9pt] leading-snug text-black" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
      <style>{`@media print { @page { margin: 0; size: A4 portrait; } body { margin: 0 !important; } }`}</style>
      <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-3">
        <div className="flex items-start gap-4">
          {logoUrl && <img src={logoUrl} alt={issuerName} className="h-14 w-auto max-w-[160px] object-contain" />}
          <div>
            <div className="text-[13pt] font-bold">{issuerName}</div>
            {issuerAddress && <div>{issuerAddress}</div>}
            {contact && <div>{contact}</div>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[18pt] font-bold tracking-wide">FACTURE</div>
          <div className="mt-0.5 font-mono text-[10pt] font-bold">{i.invoiceNumber}</div>
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-6">
        <div className="border border-[#999] p-2.5">
          <div className="text-[7.5pt] font-bold uppercase tracking-wide text-[#555]">Facturé à</div>
          <div className="mt-1 text-[10pt] font-bold">{i.customer.name}</div>
          {(i.customer.billingEmail || i.customer.contactEmail) && (
            <div className="text-[8.5pt] text-[#555]">{i.customer.billingEmail || i.customer.contactEmail}</div>
          )}
        </div>
        <table className="w-full self-start border-collapse">
          <tbody>
            {metaRows.map(row => (
              <tr key={row.label}>
                <th className="py-0.5 pr-3 text-left font-normal text-[#555]">{row.label}</th>
                <td className="py-0.5 text-right font-medium">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {transportSegments.length > 0 && (
        <section className="mt-5">
          <h2 className={PRINT_SECTION_TITLE}>Trajets et étapes facturés</h2>
          <table className="w-full border-collapse text-[8.5pt]">
            <thead>
              <tr>
                <th className={PRINT_TH}>Date</th>
                <th className={PRINT_TH}>Expédition</th>
                <th className={PRINT_TH}>Trajet</th>
                <th className={PRINT_TH}>Tracteur</th>
                <th className={PRINT_TH}>Remorque</th>
                <th className={`${PRINT_TH} text-right`}>KM</th>
                <th className={PRINT_TH}>N° PRO</th>
              </tr>
            </thead>
            <tbody>
              {transportSegments.map(s => (
                <tr key={s.key}>
                  <td className={`${PRINT_TD} whitespace-nowrap`}>{formatDate(s.date)}</td>
                  <td className={PRINT_TD}>{s.shipmentReference}</td>
                  <td className={PRINT_TD}>{s.from || '—'} → {s.to || '—'}</td>
                  <td className={`${PRINT_TD} font-mono`}>{s.tractorPlate || '—'}</td>
                  <td className={`${PRINT_TD} font-mono`}>{s.trailerPlate || '—'}</td>
                  <td className={`${PRINT_TD} ${PRINT_NUM}`}>{s.distanceKm == null ? '—' : s.distanceKm.toLocaleString('fr-FR')}</td>
                  <td className={`${PRINT_TD} font-mono`}>{s.proNumber || '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} className={`${PRINT_TD} text-right font-bold`}>Total kilométrique</td>
                <td className={`${PRINT_TD} ${PRINT_NUM} font-bold`}>{totalKm.toLocaleString('fr-FR')} km</td>
                <td className={PRINT_TD} />
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      <section className="mt-5">
        <h2 className={PRINT_SECTION_TITLE}>Détail de la facturation</h2>
        <table className="w-full border-collapse text-[8.5pt]">
          <thead>
            <tr>
              <th className={PRINT_TH}>Désignation</th>
              <th className={`${PRINT_TH} w-[150px] text-right`}>Montant ({i.currency})</th>
            </tr>
          </thead>
          <tbody>
            {i.lineItems.map(li => (
              <tr key={li.id}>
                <td className={PRINT_TD}>
                  <div className="font-medium">{li.description}</div>
                  {li.placeFrom && li.placeTo && (
                    <div className="text-[8pt] text-[#555]">{li.placeFrom} → {li.placeTo}</div>
                  )}
                  {li.lineReference && (
                    <div className="text-[8pt] text-[#555]">Réf. : {li.lineReference}</div>
                  )}
                  {hasCurrencyConversion && i.sourceCurrency && li.sourceAmountCents != null && (
                    <div className="text-[8pt] text-[#555]">
                      Origine : {formatMoney(li.sourceAmountCents, i.sourceCurrency)}
                      {exchangeRateLabel ? ` · ${exchangeRateLabel}` : ''}
                    </div>
                  )}
                </td>
                <td className={`${PRINT_TD} ${PRINT_NUM} font-medium`}>{formatMoney(li.totalCents, i.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-4 flex justify-end">
        <div className="w-[340px]">
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="py-0.5">Total HT</td>
                <td className={`py-0.5 ${PRINT_NUM}`}>{formatMoney(i.subtotalCents, i.currency)}</td>
              </tr>
              {hasCurrencyConversion && i.sourceSubtotalCents != null && (
                <tr>
                  <td className="py-0.5 text-[#555]">Total d’origine ({i.sourceCurrency})</td>
                  <td className={`py-0.5 text-[#555] ${PRINT_NUM}`}>{formatMoney(i.sourceSubtotalCents, i.sourceCurrency)}</td>
                </tr>
              )}
              {i.taxCents > 0 && (
                <tr>
                  <td className="py-0.5">TVA{i.taxRate != null ? ` (${Number(i.taxRate).toLocaleString('fr-FR')} %)` : ''}</td>
                  <td className={`py-0.5 ${PRINT_NUM}`}>{formatMoney(i.taxCents, i.currency)}</td>
                </tr>
              )}
              <tr className="border-t-[1.5pt] border-black font-bold">
                <td className="pt-1">TOTAL TTC</td>
                <td className={`pt-1 ${PRINT_NUM}`}>{formatMoney(i.totalCents, i.currency)}</td>
              </tr>
              {!!i.rasVatCents && (
                <tr>
                  <td className="py-0.5">Retenue TVA à la source{rateSuffix(i.rasVatRate)}</td>
                  <td className={`py-0.5 ${PRINT_NUM}`}>-{formatMoney(i.rasVatCents, i.currency)}</td>
                </tr>
              )}
              {!!i.rasIsCents && (
                <tr>
                  <td className="py-0.5">Retenue IS{rateSuffix(i.rasIsRate)} du HT</td>
                  <td className={`py-0.5 ${PRINT_NUM}`}>-{formatMoney(i.rasIsCents, i.currency)}</td>
                </tr>
              )}
              {withholdingCents > 0 && i.paidCents > 0 && (
                <tr>
                  <td className="py-0.5">Net après retenue</td>
                  <td className={`py-0.5 ${PRINT_NUM}`}>{formatMoney(netAfterWithholdingCents, i.currency)}</td>
                </tr>
              )}
              {i.paidCents > 0 && (
                <tr>
                  <td className="py-0.5">Acompte déjà versé</td>
                  <td className={`py-0.5 ${PRINT_NUM}`}>-{formatMoney(i.paidCents, i.currency)}</td>
                </tr>
              )}
              {(withholdingCents > 0 || i.paidCents > 0) && (
                <tr className="border-t border-black font-bold">
                  <td className="pt-1">{i.paidCents > 0 ? 'Reste à régler' : 'Net à payer après retenue'}</td>
                  <td className={`pt-1 ${PRINT_NUM}`}>{formatMoney(remainingCents, i.currency)}</td>
                </tr>
              )}
            </tbody>
          </table>
          {showCalculationNote && (
            <p className="mt-2 text-[7.8pt] leading-snug text-[#444]">
              {calculationParts.join(' ')} = <strong>{formatMoney(remainingCents, i.currency)}</strong> à régler.
              {withholdingCents > 0 && ' La retenue à la source est collectée par le client et déduite de son règlement.'}
            </p>
          )}
        </div>
      </section>

      {!!i.vatExemptionArticle && (
        <p className="mt-3 text-[8.5pt]">Exonération de TVA : {i.vatExemptionArticle}</p>
      )}
      {!!i.totalInWords && (
        <p className="mt-2 text-[8.5pt]"><span className="font-bold">Arrêtée la présente facture à la somme de :</span> {i.totalInWords}</p>
      )}

      {i.payments.length > 0 && (
        <section className="mt-5">
          <h2 className={PRINT_SECTION_TITLE}>Historique des paiements</h2>
          <table className="w-full border-collapse text-[8.5pt]">
            <thead>
              <tr>
                <th className={PRINT_TH}>Date</th>
                <th className={PRINT_TH}>Mode</th>
                <th className={PRINT_TH}>Référence</th>
                <th className={`${PRINT_TH} text-right`}>Montant</th>
              </tr>
            </thead>
            <tbody>
              {i.payments.map(p => (
                <tr key={p.id}>
                  <td className={PRINT_TD}>{formatDate(p.receivedDate)}</td>
                  <td className={PRINT_TD}>{paymentMethodLabel(p.paymentMethod)}</td>
                  <td className={PRINT_TD}>{p.referenceNumber ?? '—'}</td>
                  <td className={`${PRINT_TD} ${PRINT_NUM}`}>{formatMoney(p.amountCents, p.currency || i.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {!!i.notes && (
        <p className="mt-4 text-[8.5pt]"><span className="font-bold">Remarques :</span> {i.notes}</p>
      )}

      <footer className="invoice-print-footer hidden print:fixed print:bottom-0 print:left-0 print:right-0 print:block border-t border-black bg-white pt-2 text-[7.5pt] leading-relaxed text-[#333]">
        <div className="font-bold">{issuerName}</div>
        {[issuerAddress, contact].filter(Boolean).length > 0 && (
          <div>{[issuerAddress, contact].filter(Boolean).join(' · ')}</div>
        )}
        {legal && <div>{legal}</div>}
      </footer>
    </div>
  );
}

export default function VNextFinanceInvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [orgInfo, setOrgInfo] = useState<PrintOrgInfo | undefined>(undefined);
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
      const [invRes, orgRes] = await Promise.all([
        fetch(`${API_URL}/api/v1/invoices/${id}`),
        fetch(`${API_URL}/api/v1/organization/settings`),
      ]);
      const invJson = await invRes.json().catch(() => ({}));
      if (!invRes.ok || invJson.error) {
        throw new Error(invJson.error || `Impossible de charger la facture (${invRes.status})`);
      }
      setInvoice(invJson.data);
      // Récupération des infos de l'organisation pour l'en-tête de facture
      if (orgRes.ok) {
        try {
          const orgJson = await orgRes.json();
          const org = orgJson.data || {};
          setOrgInfo({
            name: org.name,
            address1: org.companyLotAddress,
            city: org.companyLotCity,
            phone: org.companyGsmNumbers,
            rcNumber: org.companyRcNumber,
            ifNumber: org.companyIfNumber,
            cnssNumber: org.companyCnssNumber,
            iceNumber: org.companyIceNumber,
            patenteNumber: org.companyPatenteNumber,
            capital: org.companyCapital,
          });
        } catch {
          // Les infos légales sont optionnelles : la facture reste imprimable.
        }
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  useEffect(() => {
    if (!invoice?.invoiceNumber) return;
    const previousTitle = document.title;
    document.title = `Facture ${invoice.invoiceNumber}`;

    const handleBeforePrint = () => {
      document.title = `Facture ${invoice.invoiceNumber}`;
      document.body.classList.add('printing-invoice');
    };
    const handleAfterPrint = () => {
      document.title = `Facture ${invoice.invoiceNumber}`;
      document.body.classList.remove('printing-invoice');
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-invoice');
      document.title = previousTitle;
    };
  }, [invoice?.invoiceNumber]);

  const doAction = async (action: string, body?: any): Promise<boolean> => {
    setActionLoading(action);
    try {
      const res = await fetch(`${API_URL}/api/v1/invoices/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : '{}',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || `Action impossible (${res.status})`);
      await load();
      return true;
    } catch (e: any) {
      toast.error(getErrorMessage(e, 'Action impossible sur la facture'));
      return false;
    } finally {
      setActionLoading('');
    }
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
        <h3 className="text-lg font-medium">Chargement…</h3>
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
  const exchangeRateLabel = i.exchangeRate != null && i.sourceCurrency
    ? `1 ${i.sourceCurrency} = ${Number(i.exchangeRate).toLocaleString('fr-FR', { maximumFractionDigits: 6 })} ${i.currency}`
    : null;
  const transportSnapshot = i.transportSnapshot || [];
  const tractorPlates = Array.from(
    new Set(
      transportSnapshot
        .map(trip => trip.tractorPlate)
        .filter((plate): plate is string => Boolean(plate)),
    ),
  );
  const transportSegments = transportSnapshot.flatMap((trip) =>
    (trip.segments ?? []).map((segment, index) => ({
      ...segment,
      key: `${trip.shipmentReference}-${index}`,
      shipmentReference: trip.shipmentReference,
      proNumber: trip.proNumber,
      tractorPlate: trip.tractorPlate,
      trailerPlate: trip.trailerPlate,
    })),
  );

  return (
    <>
      {createPortal(
        <InvoicePrintSheet
          invoice={i}
          orgInfo={orgInfo}
          transportSegments={transportSegments}
          hasCurrencyConversion={hasCurrencyConversion}
          exchangeRateLabel={exchangeRateLabel}
        />,
        document.body,
      )}

      <div className="space-y-6 print:hidden">
      <div className="flex items-center gap-2 text-sm print:hidden">
        <Button variant="ghost" size="sm" onClick={() => navigate('/finance/invoices')}>
          <ArrowLeft className="h-4 w-4" /> Factures
        </Button>
        <span className="text-muted-foreground">/ {i.invoiceNumber}</span>
      </div>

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

      <Card className="print:hidden">
        <CardContent className="p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold">Workflow facture</h3>
            <p className="text-sm text-muted-foreground">Suivi du statut et contrôles utiles avant émission/envoi.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['draft', 'approved', 'sent', 'partial_paid', 'paid'] as const).map((step) => {
              const rank: Record<string, number> = { draft: 0, approved: 1, sent: 2, overdue: 2, partial_paid: 3, paid: 4, void: -1 };
              const current = i.status;
              const currentRank = rank[current] ?? -1;
              const stepRank = rank[step];
              const active = current === step || (current === 'overdue' && step === 'sent');
              const done = !active && currentRank > stepRank && current !== 'void' && !(step === 'partial_paid' && current === 'paid');
              const variant = done || (active && step === 'paid') ? 'success' : active ? 'info' : 'muted';
              return (
                <Badge key={step} variant={variant as any}>
                  {statusLabel(step)}
                </Badge>
              );
            })}
            {i.status === 'overdue' && <Badge variant="destructive">En retard</Badge>}
            {i.status === 'void' && <Badge variant="destructive">Annulée</Badge>}
          </div>
          <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              { ok: !!i.customer?.name, label: 'Client renseigné' },
              { ok: (i.lineItems?.length || 0) > 0, label: 'Lignes de facture présentes' },
              { ok: (i.totalCents || 0) > 0, label: 'Montant total valide' },
              { ok: !!i.issueDate, label: "Date d'émission renseignée" },
              { ok: !!i.dueDate, label: "Date d'échéance renseignée" },
              ...((['draft', 'approved'] as string[]).includes(i.status)
                ? [{ ok: (i.lineItems?.length || 0) > 0 && (i.totalCents || 0) > 0 && !!i.customer?.name, label: 'Prête pour approbation/envoi' }]
                : []),
            ].map((item) => (
              <div key={item.label} className={cn('rounded-md border px-3 py-2', item.ok ? 'border-success/30 bg-success/5' : 'border-warning/30 bg-warning/5')}>
                <span className={item.ok ? 'text-success' : 'text-warning'}>{item.ok ? '✓' : '•'}</span>{' '}
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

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
              <div className="overflow-x-auto print:overflow-visible">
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

          <Card className="overflow-hidden print-avoid-break">
            <div className="p-5">
              <h2 className="text-lg font-semibold">Détail des trajets</h2>
              {tractorPlates.length > 0 && (
                <span className="text-xs font-semibold text-muted-foreground">
                  Tracteur : {tractorPlates.join(', ')}
                </span>
              )}
            </div>
            <Separator />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Date</TableHead>
                  <TableHead className="text-left">Trajet</TableHead>
                  <TableHead className="text-right">KM</TableHead>
                  <TableHead className="text-right">Montant ({i.currency})</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {i.lineItems.map(li => (
                  <TableRow key={li.id}>
                    <TableCell className="whitespace-nowrap">
                      {li.lineDate ? formatDate(li.lineDate) : '—'}
                    </TableCell>
                    <TableCell className="min-w-[240px]">
                      {li.description}
                      {li.placeFrom && li.placeTo && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {li.placeFrom} <span className="text-muted-foreground">→</span> {li.placeTo}
                        </div>
                      )}
                      {li.lineReference && (
                        <div className="text-xs text-muted-foreground mt-0.5">
                          Réf. : {li.lineReference}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {li.distanceKm != null ? li.distanceKm.toLocaleString('fr-FR') : '—'}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-medium">
                      {formatMoney(li.totalCents, i.currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="border-t p-5">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">Sous-total HT</span>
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
                {!!i.vatExemptionArticle && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Exonération TVA</span>
                    <span className="font-mono tabular-nums text-sm">{i.vatExemptionArticle}</span>
                  </div>
                )}
                {!!i.rasVatCents && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>RAS TVA{rateSuffix(i.rasVatRate)}</span>
                    <span className="font-mono tabular-nums">-{formatMoney(i.rasVatCents, i.currency)}</span>
                  </div>
                )}
                {!!i.rasIsCents && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>RAS IS{rateSuffix(i.rasIsRate)} du HT</span>
                    <span className="font-mono tabular-nums">-{formatMoney(i.rasIsCents, i.currency)}</span>
                  </div>
                )}
                {!!i.totalInWords && (
                  <div className="flex justify-between border-t border-border pt-2 mt-2">
                    <span className="font-semibold">Montant en lettres</span>
                    <span className="font-mono tabular-nums text-sm">{i.totalInWords}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-2 mt-2">
                  <span className="font-bold">TOTAL TTC</span>
                  <span className="font-mono tabular-nums font-bold">{formatMoney(i.totalCents, i.currency)}</span>
                </div>
                {i.paidCents > 0 && (
                  <div className="flex justify-between text-success">
                    <span>Payé</span>
                    <span className="font-mono tabular-nums">-{formatMoney(i.paidCents, i.currency)}</span>
                  </div>
                )}
                <div className={cn('flex justify-between font-bold border-t border-border pt-2', i.balanceCents > 0 ? 'text-destructive' : 'text-success')}>
                  <span>Solde dû</span>
                  <span className="font-mono tabular-nums">{formatMoney(i.balanceCents, i.currency)}</span>
                </div>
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
                      <TableCell>{paymentMethodLabel(p.paymentMethod)}</TableCell>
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
                  <dd>{paymentTermsLabel(i.paymentTermsDays)}</dd>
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
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>
      </div>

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
    </>
  );
}
