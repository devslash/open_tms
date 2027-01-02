import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CircleAlert,
  FileText,
  Grid3x3,
  List as ListIcon,
  Loader2,
  Mail,
  Plus,
  Search,
  SearchX,
  Truck,
  Users,
} from 'lucide-react';

import { API_URL } from '../api';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { EMPTY_VALUE } from '@/lib/fr';

interface Customer {
  id: string;
  name: string;
  referenceCode?: string | null;
  zone?: string | null;
  contactEmail: string | null;
  archived: boolean;
  _count?: { shipments: number; orders: number };
}

function zoneBadgeVariant(zone?: string | null): 'info' | 'secondary' | 'muted' {
  if (zone === 'Maroc') return 'info';
  if (zone === 'Europe') return 'secondary';
  return 'muted';
}

export default function VNextCustomers() {
  const navigate = useNavigate();
  const { hasPermission } = useCurrentUser();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  useEffect(() => {
    async function fetchCustomers() {
      try {
        const res = await fetch(`${API_URL}/api/v1/customers?includeArchived=true`);
        if (!res.ok) throw new Error(`Échec du chargement des clients (${res.status})`);
        const json = await res.json();
        setCustomers(json.data || []);
      } catch (err: any) {
        setError(err.message || 'Échec du chargement des clients');
      } finally {
        setLoading(false);
      }
    }
    fetchCustomers();
  }, []);

  const stats = {
    total: customers.length,
    active: customers.filter(c => !c.archived).length,
    totalShipments: customers.reduce((s, c) => s + (c._count?.shipments || 0), 0),
    totalOrders: customers.reduce((s, c) => s + (c._count?.orders || 0), 0),
  };

  const filtered = customers.filter(c => {
    if (statusFilter === 'active' && c.archived) return false;
    if (statusFilter === 'inactive' && !c.archived) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        (c.referenceCode || '').toLowerCase().includes(q) ||
        (c.zone || '').toLowerCase().includes(q) ||
        (c.contactEmail || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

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

  const statTiles = [
    { label: 'Clients', value: stats.total, icon: Users, tone: 'bg-primary/10 text-primary' },
    { label: 'Actifs', value: stats.active, icon: CheckCircle2, tone: 'bg-success/15 text-success' },
    { label: 'Voyages', value: stats.totalShipments, icon: Truck, tone: 'bg-info/15 text-info' },
    { label: 'Commandes', value: stats.totalOrders, icon: FileText, tone: 'bg-warning/15 text-warning' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clients</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {customers.length} client{customers.length > 1 ? 's' : ''} dans votre compte
          </p>
        </div>
        {hasPermission('customers:write') && (
          <Button variant="gradient" onClick={() => navigate('/customers/create')}>
            <Plus className="h-4 w-4" />
            Nouveau client
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statTiles.map(stat => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label}>
              <div className="p-5">
                <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', stat.tone)}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3 text-2xl font-bold tracking-tight">{stat.value}</div>
                <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[280px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher par nom, code, zone, contact ou email..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts ({stats.total})</SelectItem>
              <SelectItem value="active">Actifs ({stats.active})</SelectItem>
              <SelectItem value="inactive">Inactifs ({customers.filter(c => c.archived).length})</SelectItem>
            </SelectContent>
          </Select>
          <div className="ml-auto inline-flex rounded-md border border-input">
            <Button
              variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
              size="icon"
              className="rounded-r-none"
              onClick={() => setViewMode('cards')}
              aria-label="Vue cartes"
            >
              <Grid3x3 className="h-4 w-4" />
            </Button>
            <Separator orientation="vertical" />
            <Button
              variant={viewMode === 'table' ? 'secondary' : 'ghost'}
              size="icon"
              className="rounded-l-none"
              onClick={() => setViewMode('table')}
              aria-label="Vue tableau"
            >
              <ListIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {viewMode === 'cards' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(c => (
            <Card key={c.id} className="cursor-pointer transition-colors hover:border-primary/40">
              <div className="p-5">
                <div className="mb-4 flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-base font-bold text-white">
                    {c.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-base font-semibold">{c.name}</span>
                      <Badge variant={c.archived ? 'destructive' : 'success'}>
                        {c.archived ? 'Inactif' : 'Actif'}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {c.referenceCode && (
                        <span className="font-mono text-foreground/80">{c.referenceCode}</span>
                      )}
                      {c.zone && (
                        <Badge variant={zoneBadgeVariant(c.zone)} className="px-1.5 py-0 text-[10px]">
                          {c.zone}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Mail className="h-3.5 w-3.5" />
                      {c.contactEmail || EMPTY_VALUE}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Voyages</div>
                    <div className="text-sm font-semibold">{c._count?.shipments ?? 0}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Commandes</div>
                    <div className="text-sm font-semibold">{c._count?.orders ?? 0}</div>
                  </div>
                </div>
              </div>
            </Card>
          ))}
          {filtered.length === 0 && (
            <Card className="col-span-full">
              <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
                <SearchX className="h-8 w-8" />
                <h3 className="text-base font-medium">Aucun client trouvé</h3>
                <p className="text-sm">Modifiez votre recherche ou vos filtres</p>
              </div>
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Zone</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead>Voyages</TableHead>
                <TableHead>Commandes</TableHead>
                <TableHead>Statut</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(c => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-gradient text-sm font-bold text-white">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="font-semibold">{c.name}</div>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {c.referenceCode || EMPTY_VALUE}
                  </TableCell>
                  <TableCell>
                    {c.zone ? (
                      <Badge variant={zoneBadgeVariant(c.zone)}>{c.zone}</Badge>
                    ) : (
                      <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.contactEmail || EMPTY_VALUE}</TableCell>
                  <TableCell className="text-sm font-semibold">{c._count?.shipments ?? 0}</TableCell>
                  <TableCell className="text-sm font-semibold text-primary">{c._count?.orders ?? 0}</TableCell>
                  <TableCell>
                    <Badge variant={c.archived ? 'destructive' : 'success'}>
                      {c.archived ? 'Inactif' : 'Actif'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
                      <SearchX className="h-8 w-8" />
                      <h3 className="text-base font-medium">Aucun client trouvé</h3>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
