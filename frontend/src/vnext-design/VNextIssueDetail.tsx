import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  AlarmClock,
  AlarmClockOff,
  ArrowLeft,
  ArrowUpFromLine,
  Bot,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Info,
  Loader2,
  MapPin,
  Package,
  Play,
  RefreshCw,
  Truck,
  UserPlus,
  User as UserIcon,
  XCircle,
} from 'lucide-react';

import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import {
  EMPTY_VALUE,
  capaStatusLabelFr,
  fmtDateTimeFr,
  issueCategoryLabelFr,
  issuePriorityLabelFr,
  issueSourceTypeLabelFr,
  issueStatusLabelFr,
  orderStatusLabel,
  shipmentStatusLabelFr,
  slaStatusLabelFr,
} from '@/lib/fr';

function getInitials(name: string | null): string {
  if (!name) return '?';
  return name.split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

/** Some legacy records store a placeholder single character as assignee name. */
function displayAssignee(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned || cleaned.length < 2) return 'Non assigné';
  return cleaned;
}

function eventDescription(evt: any): string {
  const t = evt.eventType || '';
  const p = evt.payload || {};
  if (t === 'issue.created') return 'Incident créé';
  if (t === 'issue.status_changed') {
    return `Statut modifié : ${issueStatusLabelFr(p.previousStatus)} → ${issueStatusLabelFr(p.newStatus)}`;
  }
  if (t === 'issue.assigned') return `Affecté à ${displayAssignee(p.assigneeName || p.assigneeId)}`;
  if (t === 'issue.escalated') return `Escaladé à ${p.escalatedTo || 'quelqu’un'}`;
  if (t === 'issue.resolved') return 'Incident résolu';
  if (t === 'issue.closed') return 'Incident clôturé';
  if (t === 'issue.reopened') return 'Incident rouvert';
  if (t === 'issue.snoozed') {
    return `Mis en veille jusqu’au ${p.snoozedUntil ? fmtDateTimeFr(p.snoozedUntil) : 'plus tard'}`;
  }
  if (t === 'issue.unsnoozed') return 'Mise en veille levée';
  if (t === 'issue.needs_capa_marked') return p.needsCapa ? 'Marqué comme CAPA requise' : 'Exigence CAPA levée';
  if (t === 'issue.label_added') return 'Étiquette ajoutée';
  if (t === 'issue.label_removed') return 'Étiquette retirée';
  if (t === 'issue.updated') return `Mis à jour : ${(p.changes || []).join(', ')}`;
  return 'Mise à jour de l’incident';
}

interface IssueDetail {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  category: string;
  sourceEntityType: string | null;
  sourceEntityId: string | null;
  sourceEventId: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  escalatedTo: string | null;
  escalatedAt: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolution: string | null;
  snoozedUntil: string | null;
  snoozedBy: string | null;
  snoozedReason: string | null;
  needsCapa: boolean;
  closedAt: string | null;
  closedBy: string | null;
  createdAt: string;
  updatedAt: string;
  labelAssignments?: Array<{ label: { id: string; name: string; color: string } }>;
  capaReports?: any[];
  slaEvaluations?: any[];
  commentCount?: number;
}

type BadgeVariant = 'success' | 'destructive' | 'warning' | 'info' | 'secondary' | 'muted' | 'default';

function priorityVariant(priority: string): BadgeVariant {
  if (priority === 'critical' || priority === 'high') return 'destructive';
  if (priority === 'medium') return 'warning';
  return 'secondary';
}

function statusVariant(status: string): BadgeVariant {
  if (status === 'open') return 'info';
  if (status === 'in_progress') return 'warning';
  if (status === 'resolved') return 'success';
  return 'secondary';
}

function SourceEntityCard({ entityType, entityId }: { entityType: string | null; entityId: string | null }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!entityType || !entityId) { setLoading(false); return; }
    const url = entityType === 'shipment' ? `${API_URL}/api/v1/shipments/${entityId}` : entityType === 'order' ? `${API_URL}/api/v1/orders/${entityId}` : null;
    if (!url) { setLoading(false); return; }
    fetch(url).then(r => r.json()).then(json => setData(json.data)).catch(() => {}).finally(() => setLoading(false));
  }, [entityType, entityId]);

  if (!entityType || !entityId) {
    return (
      <Card className="p-4 text-sm text-muted-foreground">Aucune entité liée</Card>
    );
  }
  // Only shipments and orders have a detail view. Anything else, such as a pack task from the
  // warehouse module, is named rather than reported as missing.
  if (entityType !== 'shipment' && entityType !== 'order') {
    return (
      <Card className="p-4 text-sm text-muted-foreground">
        Lié à {issueSourceTypeLabelFr(entityType)} ({entityId.slice(0, 8)}), sans vue détaillée ici
      </Card>
    );
  }
  if (loading) {
    return (
      <Card className="p-4">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </Card>
    );
  }
  if (!data) {
    return <Card className="p-4 text-sm text-muted-foreground">Entité introuvable</Card>;
  }

  if (entityType === 'shipment') {
    const driver = data.loads?.[0]?.driver;
    return (
      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Truck className="h-4 w-4" />
            Voyage
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 px-4 pb-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{data.reference || data.id?.slice(0, 8)}</span>
            <Badge variant={data.status === 'delivered' ? 'success' : data.status === 'in_transit' ? 'warning' : 'info'}>
              {shipmentStatusLabelFr(data.status)}
            </Badge>
          </div>
          {data.origin && (
            <div className="flex items-center gap-2"><MapPin className="h-3 w-3 text-success" />{data.origin.name || data.origin.city}</div>
          )}
          {data.destination && (
            <div className="flex items-center gap-2"><MapPin className="h-3 w-3 text-destructive" />{data.destination.name || data.destination.city}</div>
          )}
          {data.carrier && (
            <div className="flex items-center gap-2"><Truck className="h-3 w-3" />{data.carrier.name}</div>
          )}
          {driver ? (
            <div className="flex items-center gap-2">
              <UserIcon className="h-3 w-3" />
              {driver.name}
              {driver.phone && <span className="text-primary">{driver.phone}</span>}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-warning">
              <CircleAlert className="h-3 w-3" />
              Aucun chauffeur affecté
            </div>
          )}
          <Button variant="link" size="sm" asChild className="h-auto p-0">
            <Link to={`/shipments/${entityId}`}>
              Voir le voyage
              <ExternalLink className="h-3 w-3" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const orderLabel = data.orderNumber || data.reference || data.id?.slice(0, 8);
  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Package className="h-4 w-4" />
          Commande
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 px-4 pb-4 text-sm">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold">{orderLabel}</span>
          {data.id && (
            <span className="font-mono text-xs text-muted-foreground">{data.id.slice(0, 8)}</span>
          )}
        </div>
        <div>Statut : <Badge variant="info">{orderStatusLabel(data.status)}</Badge></div>
        {data.customer && <div>Client : {data.customer.name}</div>}
        <Button variant="link" size="sm" asChild className="h-auto p-0">
          <Link to={`/orders/${entityId}`}>
            Voir la commande
            <ExternalLink className="h-3 w-3" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function IssueReportSection({ issueId }: { issueId: string }) {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/issues/${issueId}/report`)
      .then(r => r.json())
      .then(json => { if (json.data) setReport(json.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [issueId]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/issues/${issueId}/report`, { method: 'POST' });
      const json = await res.json();
      if (json.data) {
        const docRes = await fetch(`${API_URL}/api/v1/issues/${issueId}/report`);
        const docJson = await docRes.json();
        if (docJson.data) setReport(docJson.data);
      }
    } catch { /* ignore */ }
    setGenerating(false);
  };

  if (loading) return <Loader2 className="h-5 w-5 animate-spin" />;

  if (report) {
    return (
      <div className="flex items-center gap-3">
        <FileText className="h-8 w-8 text-destructive" />
        <div className="flex-1">
          <div className="text-sm font-semibold">{report.fileName}</div>
          <div className="text-xs text-muted-foreground">Généré le {fmtDateTimeFr(report.createdAt)}</div>
        </div>
        <Button variant="gradient" size="sm" asChild>
          <a href={`${API_URL}/api/v1/documents/${report.id}/download`}>
            <Download className="h-4 w-4" />
            Télécharger
          </a>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted-foreground">Aucun rapport de clôture généré pour le moment.</span>
      <Button variant="gradient" size="sm" onClick={handleGenerate} disabled={generating}>
        <FileText className="h-4 w-4" />
        {generating ? 'Génération…' : 'Générer le rapport'}
      </Button>
    </div>
  );
}

export default function VNextIssueDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [issue, setIssue] = useState<IssueDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'activity' | 'details' | 'resolution'>('activity');

  const [activity, setActivity] = useState<any[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);

  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentVisibleToCustomer, setCommentVisibleToCustomer] = useState(false);

  const [allLabels, setAllLabels] = useState<any[]>([]);
  const [showLabelPicker, setShowLabelPicker] = useState(false);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');

  const [showSnooze, setShowSnooze] = useState(false);
  const [snoozeDate, setSnoozeDate] = useState('');

  const [showAssign, setShowAssign] = useState(false);
  const [assignName, setAssignName] = useState('');

  const [showCapaInfo, setShowCapaInfo] = useState(false);

  const loadIssue = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/issues/${id}`);
      const json = await res.json();
      if (json.data) setIssue(json.data);
      else setError('Incident introuvable');
    } catch { setError('Échec du chargement de l’incident'); }
    setLoading(false);
  }, [id]);

  const loadActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/issues/${id}/activity`);
      const json = await res.json();
      setActivity(json.data || []);
    } catch { /* ignore */ }
    setActivityLoading(false);
  }, [id]);

  useEffect(() => {
    loadIssue();
    loadActivity();
    fetch(`${API_URL}/api/v1/issue-labels`).then(r => r.json()).then(j => setAllLabels(j.data || [])).catch(() => {});
  }, [loadIssue, loadActivity]);

  const doAction = async (path: string, body?: any) => {
    await fetch(`${API_URL}/api/v1/issues/${id}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    loadIssue();
    loadActivity();
  };

  const doUpdate = async (data: any) => {
    await fetch(`${API_URL}/api/v1/issues/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    loadIssue();
    loadActivity();
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    setSubmitting(true);
    await fetch(`${API_URL}/api/v1/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entityType: 'issue',
        entityId: id,
        body: newComment,
        visibleToCustomer: commentVisibleToCustomer,
      }),
    });
    setNewComment('');
    setCommentVisibleToCustomer(false);
    setSubmitting(false);
    loadActivity();
  };

  const handleAddLabel = async (labelId: string) => {
    await fetch(`${API_URL}/api/v1/issues/${id}/labels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labelId }),
    });
    setShowLabelPicker(false);
    loadIssue();
  };

  const handleRemoveLabel = async (labelId: string) => {
    await fetch(`${API_URL}/api/v1/issues/${id}/labels/${labelId}`, { method: 'DELETE' });
    loadIssue();
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
        <h3 className="text-lg font-medium">Chargement…</h3>
      </div>
    );
  }
  if (error || !issue) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <CircleAlert className="h-5 w-5" />
        {error || 'Incident introuvable'}
      </div>
    );
  }

  const labels = (issue.labelAssignments || []).map((a: any) => a.label);
  const isSnoozed = issue.snoozedUntil && new Date(issue.snoozedUntil) > new Date();
  const priorityLabel = issuePriorityLabelFr(issue.priority);
  const statusLabel = issueStatusLabelFr(issue.status);
  const categoryLabel = issueCategoryLabelFr(issue.category);
  const showCategoryBadge = categoryLabel !== priorityLabel && categoryLabel !== statusLabel;
  const assigneeLabel = displayAssignee(issue.assigneeName);
  const hasAssignee = assigneeLabel !== 'Non assigné';

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={() => navigate('/issues')} className="-ml-3 self-start">
        <ArrowLeft className="h-4 w-4" />
        Retour aux incidents
      </Button>

      <div className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          {editingTitle ? (
            <Input
              value={titleDraft}
              onChange={e => setTitleDraft(e.target.value)}
              autoFocus
              onBlur={() => { if (titleDraft.trim() && titleDraft !== issue.title) doUpdate({ title: titleDraft }); setEditingTitle(false); }}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              className="flex-1 min-w-[300px] text-2xl font-bold"
            />
          ) : (
            <h1 className="flex-1 cursor-pointer text-3xl font-bold tracking-tight" onClick={() => { setTitleDraft(issue.title); setEditingTitle(true); }}>
              {issue.title}
            </h1>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={priorityVariant(issue.priority)}>{priorityLabel}</Badge>
            <Badge variant={statusVariant(issue.status)}>{statusLabel}</Badge>
            {showCategoryBadge && <Badge variant="muted">{categoryLabel}</Badge>}
            {issue.needsCapa && (
              <Badge variant="warning"><ClipboardList className="h-3 w-3" />CAPA requise</Badge>
            )}
            {isSnoozed && (
              <Badge variant="secondary"><AlarmClock className="h-3 w-3" />En veille</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {labels.map((l: any) => (
            <span
              key={l.id}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-white"
              style={{ background: l.color }}
            >
              {l.name}
              <button onClick={() => handleRemoveLabel(l.id)} className="text-white/80 hover:text-white" aria-label={`Retirer l’étiquette ${l.name}`}>&times;</button>
            </span>
          ))}
          <div className="relative">
            <Button variant="outline" size="sm" onClick={() => setShowLabelPicker(!showLabelPicker)}>+ Étiquette</Button>
            {showLabelPicker && (
              <div className="absolute left-0 top-full z-10 mt-1 min-w-[160px] rounded-md border border-border bg-popover p-2 shadow-lg">
                {allLabels.filter(l => !labels.find((el: any) => el.id === l.id)).map((l: any) => (
                  <button
                    key={l.id}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors hover:bg-muted"
                    onClick={() => handleAddLabel(l.id)}
                  >
                    <span className="h-3 w-3 rounded-full" style={{ background: l.color }} />
                    {l.name}
                  </button>
                ))}
                {allLabels.filter(l => !labels.find((el: any) => el.id === l.id)).length === 0 && (
                  <div className="p-2 text-xs text-muted-foreground">Aucune autre étiquette</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {issue.status === 'open' && (
          <Button onClick={() => doAction('/status', { status: 'in_progress' })}>
            <Play className="h-4 w-4" />
            Prendre en charge
          </Button>
        )}
        {(issue.status === 'open' || issue.status === 'in_progress') && (
          <Button variant="default" onClick={() => { const r = prompt('Notes de résolution (facultatif) :'); doAction('/status', { status: 'resolved', resolution: r || undefined }); }}>
            <CheckCircle2 className="h-4 w-4" />
            Résoudre
          </Button>
        )}
        {(issue.status === 'open' || issue.status === 'in_progress' || issue.status === 'resolved') && (
          <Button variant="outline" onClick={() => doAction('/close')}>
            <XCircle className="h-4 w-4" />
            Clôturer
          </Button>
        )}
        {(issue.status === 'resolved' || issue.status === 'closed') && (
          <Button variant="outline" onClick={() => doAction('/reopen')}>
            <RefreshCw className="h-4 w-4" />
            Rouvrir
          </Button>
        )}
        <Button variant="outline" onClick={() => setShowAssign(!showAssign)}>
          <UserPlus className="h-4 w-4" />
          Affecter
        </Button>
        <Button variant="outline" onClick={() => { const to = prompt('Escalader vers :'); const reason = prompt('Motif :'); if (to) doAction('/escalate', { escalatedTo: to, reason }); }}>
          <ArrowUpFromLine className="h-4 w-4" />
          Escalader
        </Button>
        {!isSnoozed ? (
          <Button variant="outline" onClick={() => setShowSnooze(!showSnooze)}>
            <AlarmClock className="h-4 w-4" />
            Mettre en veille
          </Button>
        ) : (
          <Button variant="outline" onClick={() => doAction('/unsnooze')}>
            <AlarmClockOff className="h-4 w-4" />
            Lever la veille
          </Button>
        )}
        <Button variant={issue.needsCapa ? 'default' : 'outline'} onClick={() => doAction('/needs-capa', { needsCapa: !issue.needsCapa })}>
          <ClipboardList className="h-4 w-4" />
          {issue.needsCapa ? 'Retirer CAPA' : 'CAPA requise'}
        </Button>
      </div>

      {showAssign && (
        <Card className="flex items-center gap-2 p-3">
          <Input className="flex-1" placeholder="Nom de l’assigné" value={assignName} onChange={e => setAssignName(e.target.value)} />
          <Button variant="gradient" onClick={() => {
            if (assignName.trim()) {
              doAction('/assign', { assigneeId: assignName.toLowerCase().replace(/\s/g, '.'), assigneeName: assignName });
              setShowAssign(false);
              setAssignName('');
            }
          }}>
            Affecter
          </Button>
          <Button variant="outline" onClick={() => setShowAssign(false)}>Annuler</Button>
        </Card>
      )}

      {showSnooze && (
        <Card className="flex items-center gap-2 p-3">
          <DatePicker type="datetime-local" value={snoozeDate} onChange={e => setSnoozeDate(e.target.value)} className="flex-1" />
          <Button variant="gradient" onClick={() => {
            if (snoozeDate) {
              doAction('/snooze', { until: new Date(snoozeDate).toISOString() });
              setShowSnooze(false);
              setSnoozeDate('');
            }
          }}>
            Mettre en veille
          </Button>
          <Button variant="outline" onClick={() => setShowSnooze(false)}>Annuler</Button>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 border-b border-border">
            {(['activity', 'details', ...(issue.status === 'resolved' || issue.status === 'closed' ? ['resolution'] : [])] as const).map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab as any)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                  activeTab === tab
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab === 'activity' ? 'Activité' : tab === 'details' ? 'Détails' : 'Résolution'}
              </button>
            ))}
          </div>

          {activeTab === 'activity' && (
            <Card>
              <CardContent className="space-y-2 p-4">
                {activityLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : activity.length === 0 ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">Aucune activité pour le moment</div>
                ) : (
                  <div className="flex flex-col">
                    {activity.map((item, idx) => (
                      item.type === 'comment' ? (
                        <div
                          key={item.id}
                          className={cn('flex gap-3 py-3', idx < activity.length - 1 && 'border-b border-border')}
                        >
                          <div className={cn(
                            'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white',
                            item.authorType === 'agent' ? 'bg-info' : 'bg-primary',
                          )}>
                            {item.authorType === 'agent' ? <Bot className="h-4 w-4" /> : getInitials(item.authorName)}
                          </div>
                          <div className="flex-1">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold">{item.authorName || 'Utilisateur inconnu'}</span>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                {item.authorType === 'customer' ? (
                                  <Badge variant="info" className="gap-1"><UserIcon className="h-3 w-3" />Client</Badge>
                                ) : item.visibleToCustomer ? (
                                  <Badge variant="success" className="gap-1"><Eye className="h-3 w-3" />Partagé avec le client</Badge>
                                ) : (
                                  <Badge variant="muted" className="gap-1"><EyeOff className="h-3 w-3" />Interne uniquement</Badge>
                                )}
                                <span>{fmtDateTimeFr(item.timestamp)}</span>
                              </div>
                            </div>
                            <p className="text-sm leading-relaxed">{item.body}</p>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={item.id}
                          className={cn(
                            'flex items-center gap-2 py-2 text-xs text-muted-foreground',
                            idx < activity.length - 1 && 'border-b border-border',
                          )}
                        >
                          <Info className="h-4 w-4" />
                          <span>{eventDescription(item)}</span>
                          <span className="ml-auto">{fmtDateTimeFr(item.timestamp)}</span>
                        </div>
                      )
                    ))}
                  </div>
                )}

                <Separator className="my-3" />
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      placeholder="Ajouter un commentaire…"
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                      className="flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button variant="gradient" onClick={handleAddComment} disabled={submitting || !newComment.trim()} className="self-end">
                      {submitting ? '…' : 'Publier'}
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={commentVisibleToCustomer}
                      onChange={e => setCommentVisibleToCustomer(e.target.checked)}
                      className="h-4 w-4 rounded border-input"
                    />
                    Visible par le client dans son portail
                  </label>
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'details' && (
            <Card>
              <CardContent className="grid gap-3 p-4 md:grid-cols-2">
                <div className="md:col-span-2 space-y-2">
                  <Label>Description</Label>
                  {editingDesc ? (
                    <div className="flex gap-2">
                      <textarea
                        value={descDraft}
                        onChange={e => setDescDraft(e.target.value)}
                        rows={4}
                        className="flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <div className="flex flex-col gap-2">
                        <Button variant="gradient" onClick={() => { doUpdate({ description: descDraft }); setEditingDesc(false); }}>Enregistrer</Button>
                        <Button variant="outline" onClick={() => setEditingDesc(false)}>Annuler</Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => { setDescDraft(issue.description || ''); setEditingDesc(true); }}
                      className="min-h-[40px] cursor-pointer rounded-md border border-input p-2 text-sm hover:border-primary/40"
                    >
                      {issue.description || <span className="text-muted-foreground">Cliquez pour ajouter une description…</span>}
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Catégorie</Label>
                  <div className="text-sm">{categoryLabel}</div>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Type de source</Label>
                  <div className="text-sm">{issueSourceTypeLabelFr(issue.sourceEntityType)}</div>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Entité source</Label>
                  <div className="font-mono text-sm">{issue.sourceEntityId?.slice(0, 12) || EMPTY_VALUE}</div>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Créé le</Label>
                  <div className="text-sm">{fmtDateTimeFr(issue.createdAt)}</div>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Mis à jour le</Label>
                  <div className="text-sm">{fmtDateTimeFr(issue.updatedAt)}</div>
                </div>
                {issue.escalatedTo && (
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Escaladé à</Label>
                    <div className="text-sm">{issue.escalatedTo}</div>
                  </div>
                )}
                {issue.escalatedAt && (
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">Escaladé le</Label>
                    <div className="text-sm">{fmtDateTimeFr(issue.escalatedAt)}</div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {activeTab === 'resolution' && (
            <Card>
              <CardContent className="space-y-4 p-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="md:col-span-2 space-y-1">
                    <Label className="text-muted-foreground">Résolution</Label>
                    <div className="text-sm">{issue.resolution || <span className="text-muted-foreground">Aucune note de résolution</span>}</div>
                  </div>
                  {issue.resolvedBy && (
                    <div className="space-y-1">
                      <Label className="text-muted-foreground">Résolu par</Label>
                      <div className="text-sm">{issue.resolvedBy}</div>
                    </div>
                  )}
                  {issue.resolvedAt && (
                    <div className="space-y-1">
                      <Label className="text-muted-foreground">Résolu le</Label>
                      <div className="text-sm">{fmtDateTimeFr(issue.resolvedAt)}</div>
                    </div>
                  )}
                  {issue.closedBy && (
                    <div className="space-y-1">
                      <Label className="text-muted-foreground">Clôturé par</Label>
                      <div className="text-sm">{issue.closedBy}</div>
                    </div>
                  )}
                  {issue.closedAt && (
                    <div className="space-y-1">
                      <Label className="text-muted-foreground">Clôturé le</Label>
                      <div className="text-sm">{fmtDateTimeFr(issue.closedAt)}</div>
                    </div>
                  )}
                </div>
                <Separator />
                <div>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <FileText className="h-4 w-4" />
                    Rapport de clôture
                  </h3>
                  <IssueReportSection issueId={id!} />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-3">
          <SourceEntityCard entityType={issue.sourceEntityType} entityId={issue.sourceEntityId} />

          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm">Statut SLA</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 text-sm">
              {(issue.slaEvaluations || []).length === 0 ? (
                <div className="text-muted-foreground">Aucune règle SLA active</div>
              ) : (
                (issue.slaEvaluations || []).map((sla: any, idx: number) => (
                  <div
                    key={idx}
                    className={cn(
                      'flex items-center justify-between py-2',
                      idx < (issue.slaEvaluations || []).length - 1 && 'border-b border-border',
                    )}
                  >
                    <span className="text-xs">{sla.ruleName || sla.ruleType}</span>
                    <Badge variant={sla.status === 'breached' ? 'destructive' : sla.status === 'warning' ? 'warning' : 'info'}>
                      {slaStatusLabelFr(sla.status)}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm">Affectation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 px-4 pb-4 text-sm">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {hasAssignee ? getInitials(assigneeLabel) : '—'}
                </div>
                <span className={hasAssignee ? undefined : 'text-muted-foreground'}>{assigneeLabel}</span>
              </div>
              {issue.escalatedTo && <div className="text-xs text-destructive">Escaladé à : {issue.escalatedTo}</div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                Rapports CAPA
                <button
                  type="button"
                  onClick={() => setShowCapaInfo(v => !v)}
                  aria-label="À propos des rapports CAPA"
                  aria-expanded={showCapaInfo}
                  aria-describedby="capa-info-text"
                  title="Actions correctives et préventives : analyse de la cause racine et prévention de récidive"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  i
                </button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 px-4 pb-4 text-sm">
              {showCapaInfo && (
                <p id="capa-info-text" role="tooltip" className="rounded-md border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
                  Actions correctives et préventives : analyse de la cause racine et prévention de récidive.
                </p>
              )}
              {(issue.capaReports || []).length === 0 ? (
                <div className="text-muted-foreground">Aucun rapport CAPA lié</div>
              ) : (
                (issue.capaReports || []).map((capa: any) => (
                  <div key={capa.id} className="flex items-center justify-between">
                    <Link to="/quality/capa" className="text-xs text-primary hover:underline">{capa.reportNumber}</Link>
                    <Badge variant="muted">{capaStatusLabelFr(capa.status)}</Badge>
                  </div>
                ))
              )}
              {issue.needsCapa && (
                <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/10 p-2 text-xs text-warning">
                  <ClipboardList className="h-3 w-3" />
                  CAPA requise pour cet incident
                </div>
              )}
              <Button variant="outline" size="sm" asChild className="w-full">
                <Link to={`/quality/capa?createFromIssue=${id}`}>Créer un rapport CAPA</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
