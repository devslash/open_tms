import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Download,
  Eye,
  File,
  FileText,
  Filter,
  Folder,
  Gavel,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { API_URL } from '../api';
import { downloadApiFile } from '@/lib/fileDownload';
import { readApiError } from '@/lib/apiFeedback';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  UploadDocumentDialog,
  type EntityOptions,
} from '@/components/UploadDocumentDialog';

const EMPTY_ENTITY_OPTIONS: EntityOptions = { shipment: [], order: [], carrier: [], customer: [] };

function formatFileSize(bytes: number): string {
  if (!bytes) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type DocVariant = 'info' | 'warning' | 'muted';

function docTypeLabel(documentType: string): { type: string; variant: DocVariant } {
  switch ((documentType || '').toLowerCase()) {
    case 'bol': return { type: 'BOL', variant: 'info' };
    case 'customs': return { type: 'Douane', variant: 'warning' };
    case 'attachment': return { type: 'Pièce jointe', variant: 'muted' };
    default: return { type: 'Pièce jointe', variant: 'muted' };
  }
}

function DocIcon({ mimeType, className }: { mimeType: string; className?: string }) {
  if (mimeType && mimeType.startsWith('image/')) return <ImageIcon className={className} />;
  return <FileText className={className} />;
}

const STAT_TONES = {
  primary: 'bg-primary/10 text-primary',
  info: 'bg-info/15 text-info',
  warning: 'bg-warning/15 text-warning',
  muted: 'bg-muted text-muted-foreground',
} as const;

const DATE_FILTER_DAYS: Record<string, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
};

export default function VNextDocuments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = useCurrentUser();
  const canManageDocuments = hasPermission('documents:generate');
  const orderIdFilter = searchParams.get('orderId') || '';
  const shipmentIdFilter = searchParams.get('shipmentId') || '';
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [entityOptions, setEntityOptions] = useState<EntityOptions>(EMPTY_ENTITY_OPTIONS);

  const loadDocuments = useCallback(async () => {
    try {
      setError('');
      const params = new URLSearchParams();
      if (orderIdFilter) params.set('orderId', orderIdFilter);
      if (shipmentIdFilter) params.set('shipmentId', shipmentIdFilter);
      const qs = params.toString();
      const res = await fetch(`${API_URL}/api/v1/documents${qs ? `?${qs}` : ''}`);
      if (!res.ok) throw new Error('Échec du chargement des documents');
      const json = await res.json();
      setDocuments(json.data || []);
    } catch (e: any) {
      setError(e.message || 'Échec du chargement des documents');
    } finally {
      setLoading(false);
    }
  }, [orderIdFilter, shipmentIdFilter]);

  useEffect(() => {
    setLoading(true);
    loadDocuments();
  }, [loadDocuments]);

  // Entity lists back both the upload dialog pickers and the readable "Entité" column.
  useEffect(() => {
    let cancelled = false;
    const load = async (url: string): Promise<any[]> => {
      try {
        const res = await fetch(`${API_URL}${url}`);
        if (!res.ok) return [];
        const json = await res.json();
        return Array.isArray(json.data) ? json.data : [];
      } catch {
        return [];
      }
    };
    Promise.all([
      load('/api/v1/shipments'),
      load('/api/v1/orders'),
      load('/api/v1/carriers'),
      load('/api/v1/customers'),
    ]).then(([shipments, orders, carriers, customers]) => {
      if (cancelled) return;
      const customerName = new Map<string, string>(customers.map((c: any) => [c.id, c.name]));
      setEntityOptions({
        shipment: shipments.map((s: any) => {
          const route = [s.origin?.city, s.destination?.city].filter(Boolean).join(' → ');
          return { id: s.id, label: `${s.reference || s.id}${route ? ` · ${route}` : ''}` };
        }),
        order: orders.map((o: any) => {
          const customer = o.customerId ? customerName.get(o.customerId) : undefined;
          return { id: o.id, label: `${o.orderNumber || o.id}${customer ? ` · ${customer}` : ''}` };
        }),
        carrier: carriers.map((c: any) => ({ id: c.id, label: c.name || c.id })),
        customer: customers.map((c: any) => ({ id: c.id, label: c.name || c.id })),
      });
    });
    return () => { cancelled = true; };
  }, []);

  const entityLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of entityOptions.shipment) map.set(o.id, `Voyage ${o.label}`);
    for (const o of entityOptions.order) map.set(o.id, `Commande ${o.label}`);
    for (const o of entityOptions.carrier) map.set(o.id, `Transporteur ${o.label}`);
    for (const o of entityOptions.customer) map.set(o.id, `Client ${o.label}`);
    return map;
  }, [entityOptions]);

  const clearEntityFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('orderId');
    next.delete('shipmentId');
    setSearchParams(next);
  };

  const shortId = (value: string) => value.slice(0, 8);

  const mappedDocs = documents.map((d: any) => {
    const { type, variant } = docTypeLabel(d.documentType);
    const linkedId = d.shipmentId || d.orderId || d.carrierId || d.customerId;
    const entity = linkedId ? entityLabels.get(linkedId) || `Réf. ${shortId(linkedId)}` : 'Non rattaché';
    const size = formatFileSize(d.fileSize);
    const created = d.createdAt ? new Date(d.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A';
    return { ...d, type, variant, entity, size, created, name: d.fileName || d.documentNumber || 'Sans nom' };
  });

  const typeCounts = {
    all: mappedDocs.length,
    bol: mappedDocs.filter((d: any) => d.type === 'BOL').length,
    customs: mappedDocs.filter((d: any) => d.type === 'Douane').length,
    attachment: mappedDocs.filter((d: any) => d.type === 'Pièce jointe').length,
  };

  const dateFloor = DATE_FILTER_DAYS[dateFilter]
    ? Date.now() - DATE_FILTER_DAYS[dateFilter] * 24 * 60 * 60 * 1000
    : null;

  const filtered = mappedDocs.filter((d: any) => {
    if (typeFilter === 'bol' && d.type !== 'BOL') return false;
    if (typeFilter === 'customs' && d.type !== 'Douane') return false;
    if (typeFilter === 'attachment' && d.type !== 'Pièce jointe') return false;
    if (dateFloor && (!d.createdAt || new Date(d.createdAt).getTime() < dateFloor)) return false;
    if (search) {
      const q = search.toLowerCase();
      return d.name.toLowerCase().includes(q) || d.entity.toLowerCase().includes(q);
    }
    return true;
  });

  const handleDownload = async (doc: any) => {
    setDownloadingId(doc.id);
    try {
      await downloadApiFile(`/api/v1/documents/${doc.id}/download`, doc.fileName || 'document');
    } catch (e: any) {
      toast.error(e.message || 'Téléchargement impossible');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (doc: any) => {
    if (!window.confirm(`Supprimer « ${doc.fileName || 'ce document'} » ? Le fichier stocké sera également supprimé.`)) return;
    setDeletingId(doc.id);
    try {
      const res = await fetch(`${API_URL}/api/v1/documents/${doc.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await readApiError(res, 'Suppression impossible'));
      toast.success('Document supprimé');
      await loadDocuments();
    } catch (e: any) {
      toast.error(e.message || 'Suppression impossible');
    } finally {
      setDeletingId(null);
    }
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
        <XCircle className="h-5 w-5" />
        {error}
      </div>
    );
  }

  const stats = [
    { tone: 'primary' as const, label: 'Total documents', value: typeCounts.all, icon: Folder, key: 'all' },
    { tone: 'info' as const, label: 'Connaissements (B/L)', value: typeCounts.bol, icon: FileText, key: 'bol' },
    { tone: 'warning' as const, label: 'Formulaires douaniers', value: typeCounts.customs, icon: Gavel, key: 'customs' },
    { tone: 'muted' as const, label: 'Pièces jointes', value: typeCounts.attachment, icon: Paperclip, key: 'attachment' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Documents</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Connaissements, formulaires douaniers et pièces jointes téléversées.
          </p>
        </div>
        {canManageDocuments && (
          <Button variant="gradient" onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" />
            Téléverser
          </Button>
        )}
      </div>

      {(orderIdFilter || shipmentIdFilter) && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-info/30 bg-info/10 p-3 text-sm text-info">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4" />
            <span>
              Filtré sur {orderIdFilter ? 'la commande' : 'le voyage'}{' '}
              <span className="font-mono text-xs">{orderIdFilter || shipmentIdFilter}</span>
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={clearEntityFilter}>
            <X className="h-4 w-4" />
            Retirer le filtre
          </Button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(stat => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.key}
              onClick={() => setTypeFilter(stat.key)}
              className={cn('cursor-pointer p-5 hover:border-primary/40', typeFilter === stat.key && 'border-primary/60')}
            >
              <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', STAT_TONES[stat.tone])}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight">{stat.value}</div>
              <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Rechercher un document…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les types</SelectItem>
                <SelectItem value="bol">BOL</SelectItem>
                <SelectItem value="customs">Douane</SelectItem>
                <SelectItem value="attachment">Pièce jointe</SelectItem>
              </SelectContent>
            </Select>
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les dates</SelectItem>
                <SelectItem value="7d">7 derniers jours</SelectItem>
                <SelectItem value="30d">30 derniers jours</SelectItem>
                <SelectItem value="90d">90 derniers jours</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <span className="text-sm text-muted-foreground">{filtered.length} document{filtered.length > 1 ? 's' : ''}</span>
        </div>
        <Separator />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Document</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Entité</TableHead>
              <TableHead>Taille</TableHead>
              <TableHead>Créé le</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((doc: any) => (
              <TableRow key={doc.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <DocIcon mimeType={doc.mimeType} className="h-5 w-5 text-muted-foreground" />
                    <div className="min-w-0">
                      <span className="font-medium">{doc.name}</span>
                      {doc.notes && (
                        <span className="block truncate text-xs text-muted-foreground">{doc.notes}</span>
                      )}
                    </div>
                  </div>
                </TableCell>
                <TableCell><Badge variant={doc.variant}>{doc.type}</Badge></TableCell>
                <TableCell>
                  <span className="text-sm text-muted-foreground">{doc.entity}</span>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{doc.size}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{doc.created}</TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {doc.documentType === 'bol' && (
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                        <Link to={`/documents/${doc.id}/view`} title="Voir le B/L">
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Télécharger"
                      disabled={downloadingId === doc.id}
                      onClick={() => handleDownload(doc)}
                    >
                      {downloadingId === doc.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </Button>
                    {canManageDocuments && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Supprimer"
                        disabled={deletingId === doc.id}
                        onClick={() => handleDelete(doc)}
                      >
                        {deletingId === doc.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  <File className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  Aucun document trouvé
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      <UploadDocumentDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploaded={loadDocuments}
        entityOptions={entityOptions}
      />
    </div>
  );
}
