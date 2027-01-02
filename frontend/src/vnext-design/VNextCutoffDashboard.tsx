import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ShipmentStatusBadge } from '@/components/ui/status-badge';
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

interface AtRiskShipment {
  id: string;
  reference: string;
  status: string;
  lastCutoffRiskSeverity: string | null;
  lastCutoffRiskAt: string | null;
  lastCutoffRiskIssueId: string | null;
  carrier: { id: string; name: string } | null;
  customer: { id: string; name: string } | null;
}

export default function VNextCutoffDashboard() {
  const [shipments, setShipments] = useState<AtRiskShipment[]>([]);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (severityFilter !== 'all') params.set('severity', severityFilter);
      const res = await fetch(`${API_URL}/api/v1/cutoff-monitor/at-risk?${params}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Chargement impossible');
      setShipments(json.data || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible');
      setShipments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [severityFilter]);

  const handleRunNow = async () => {
    setRunning(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/cutoff-monitor/run`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Analyse impossible');
      if (json.data) {
        toast.success(
          `Analyse terminée : ${json.data.evaluated} expéditions évaluées, ${json.data.atRisk} à risque (${json.data.critical} critique, ${json.data.warning} avertissement), ${json.data.notified} notifiées.`,
        );
      }
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Analyse impossible');
    } finally {
      setRunning(false);
    }
  };

  const critical = shipments.filter(s => s.lastCutoffRiskSeverity === 'critical').length;
  const warning = shipments.filter(s => s.lastCutoffRiskSeverity === 'warning').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Seuil à risque</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Les expéditions devraient manquer une date limite du transporteur. Les avertissements et les gravités critiques soulèvent automatiquement des problèmes de tri.
          </p>
        </div>
        <Button variant="outline" onClick={handleRunNow} disabled={running}>
          {running ? 'Analyse en cours...' : 'Lancer l\'analyse maintenant'}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">À risque</div>
            <div className="mt-1 text-3xl font-bold">{shipments.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">Critique</div>
            <div className="mt-1 text-3xl font-bold text-destructive">{critical}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-muted-foreground">Avertissement</div>
            <div className="mt-1 text-3xl font-bold text-warning">{warning}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-4">
          <Select value={severityFilter} onValueChange={setSeverityFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous à risque</SelectItem>
              <SelectItem value="critical">Critique uniquement</SelectItem>
              <SelectItem value="warning">Avertissement uniquement</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
        {error && <div className="px-4 pb-2 text-sm text-destructive">{error}</div>}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Expédition</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead>Transporteur</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Gravité</TableHead>
              <TableHead>Signalé</TableHead>
              <TableHead>Problème</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
                </TableCell>
              </TableRow>
            )}
            {!loading && shipments.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  Aucune expédition à risque. Les analyses s'exécutent automatiquement toutes les 5 minutes.
                </TableCell>
              </TableRow>
            )}
            {shipments.map(s => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link to={`/shipments/${s.id}`} className="font-mono text-sm font-semibold text-primary hover:underline">
                    {s.reference}
                  </Link>
                </TableCell>
                <TableCell><ShipmentStatusBadge status={s.status} /></TableCell>
                <TableCell>{s.carrier?.name ?? '-'}</TableCell>
                <TableCell>{s.customer?.name ?? '-'}</TableCell>
                <TableCell>
                  <Badge variant={s.lastCutoffRiskSeverity === 'critical' ? 'destructive' : 'warning'}>
                    {s.lastCutoffRiskSeverity}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {s.lastCutoffRiskAt ? new Date(s.lastCutoffRiskAt).toLocaleString() : '-'}
                </TableCell>
                <TableCell>
                  {s.lastCutoffRiskIssueId
                    ? <Link to={`/issues/${s.lastCutoffRiskIssueId}`} className="font-mono text-sm text-primary hover:underline">Voir le problème</Link>
                    : <span className="text-muted-foreground">-</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
