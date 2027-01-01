import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Loader2, Plus, RotateCcw, CircleAlert } from 'lucide-react';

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

interface Rma {
  id: string;
  rmaNumber: string;
  customerId: string;
  orderId: string;
  status: string;
  returnReason: string;
  suggestedRefundCents: number;
  actualRefundCents: number | null;
  requestedAt: string;
  completedAt: string | null;
  initiatedVia: string;
  _count: { lines: number };
}

type BadgeVariant = 'success' | 'info' | 'warning' | 'destructive' | 'muted' | 'secondary' | 'default';

function statusVariant(s: string): BadgeVariant {
  switch (s) {
    case 'requested': return 'info';
    case 'authorized': return 'default';
    case 'in_transit': return 'warning';
    case 'received': return 'warning';
    case 'inspecting': return 'warning';
    case 'dispositioning': return 'warning';
    case 'completed': return 'success';
    case 'rejected': return 'destructive';
    default: return 'secondary';
  }
}

function formatStatus(s: string): string {
  const map: Record<string, string> = {
    requested: 'Demandé',
    authorized: 'Autorisé',
    in_transit: 'En transit',
    received: 'Reçu',
    inspecting: 'Inspection',
    dispositioning: 'Disposition',
    completed: 'Terminé',
    rejected: 'Refusé',
  };
  return map[s] || s.replaceAll('_', ' ');
}

function formatReason(s: string): string {
  const map: Record<string, string> = {
    damaged: 'Endommagé',
    wrong_item: 'Mauvais article',
    not_as_described: 'Non conforme',
    other: 'Autre',
  };
  return map[s] || s.replaceAll('_', ' ');
}

function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MAD';
}

export default function VNextReturns() {
  const navigate = useNavigate();
  const [rmas, setRmas] = useState<Rma[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const url = statusFilter !== 'all'
      ? `${API_URL}/api/v1/rmas?status=${statusFilter}`
      : `${API_URL}/api/v1/rmas`;
    fetch(url)
      .then(async r => {
        const res = await r.json().catch(() => ({}));
        if (!res.ok && r.status >= 400) throw new Error(res.error || 'Chargement impossible');
        if (res.error) throw new Error(res.error);
        setRmas(res.data || []);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Chargement impossible'))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  const filtered = rmas.filter(r =>
    !search || r.rmaNumber.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Retours (RMA)</h1>
          <p className="mt-1 text-sm text-muted-foreground">Gérer les retours de la demande jusqu’au remboursement</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate('/returns/refund-review')}>
            <Banknote className="h-4 w-4" />
            Revue remboursements
          </Button>
          <Button variant="gradient" onClick={() => navigate('/returns/create')}>
            <Plus className="h-4 w-4" />
            Nouveau RMA
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            <SelectItem value="requested">Demandé</SelectItem>
            <SelectItem value="authorized">Autorisé</SelectItem>
            <SelectItem value="in_transit">En transit</SelectItem>
            <SelectItem value="received">Reçu</SelectItem>
            <SelectItem value="inspecting">Inspection</SelectItem>
            <SelectItem value="dispositioning">Disposition</SelectItem>
            <SelectItem value="completed">Terminé</SelectItem>
            <SelectItem value="rejected">Refusé</SelectItem>
          </SelectContent>
        </Select>
        <Input placeholder="Rechercher un n° RMA..." value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm" />
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="h-5 w-5" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <RotateCcw className="h-12 w-12 text-muted-foreground" />
            <h3 className="text-base font-medium">Aucun RMA</h3>
            <p className="text-sm text-muted-foreground">Créez un RMA manuellement ou attendez une demande du portail client.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>N° RMA</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Motif</TableHead>
                <TableHead>Lines</TableHead>
                <TableHead>Suggested Refund</TableHead>
                <TableHead>Actual</TableHead>
                <TableHead>Via</TableHead>
                <TableHead>Demandé le</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(r => (
                <TableRow key={r.id} className="cursor-pointer" onClick={() => navigate(`/returns/${r.id}`)}>
                  <TableCell className="font-mono text-sm font-semibold">{r.rmaNumber}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(r.status)}>{formatStatus(r.status)}</Badge>
                  </TableCell>
                  <TableCell>{formatReason(r.returnReason)}</TableCell>
                  <TableCell>{r._count?.lines ?? 0}</TableCell>
                  <TableCell>{formatMoney(r.suggestedRefundCents)}</TableCell>
                  <TableCell>{r.actualRefundCents != null ? `$${(r.actualRefundCents / 100).toFixed(2)}` : '-'}</TableCell>
                  <TableCell><Badge variant="secondary">{formatStatus(r.initiatedVia)}</Badge></TableCell>
                  <TableCell>{new Date(r.requestedAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
