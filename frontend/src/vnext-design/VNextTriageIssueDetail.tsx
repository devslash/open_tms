/**
 * Triage issue detail — the context view.
 *
 * The existing VNextIssueDetail owns the full lifecycle (comments, labels,
 * snooze, CAPA, closure report). This page answers the triage-specific
 * question instead: why do we believe this, what else is wrong with the same
 * entity, and is it worth acting on. It links out to the full detail page for
 * everything else rather than duplicating it.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Lock, EyeOff, ExternalLink, Radio } from 'lucide-react';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import {
  triageApi, TriageContext, fmtDuration, timeAgo, STATUS_LABEL, PRIORITY_VARIANT,
} from './triage/api';
import {
  issueCategoryLabelFr,
  issuePriorityLabelFr,
  issueSourceTypeLabelFr,
  pluralFr,
} from '@/lib/fr';
import {
  TriageLoading, TriageError, TriageEmpty, ConfidenceMeter, SlaPill, StatTile, StatGrid,
} from './triage/components';

export default function VNextTriageIssueDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<TriageContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setCtx(await triageApi.context(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur inconnue');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    setActing(true);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de l’action');
    } finally {
      setActing(false);
    }
  };

  const issue = ctx?.issue as (Record<string, unknown> & {
    id: string; title: string; description?: string | null; status: string; priority: string;
    category: string; issueType?: string | null; latched?: boolean;
    signalScore?: number; signalCount?: number; isNoise?: boolean; noiseReason?: string | null;
    slaDeadline?: string | null; slaBreach?: boolean;
    timeToFirstResponseMins?: number | null; timeToResolutionMins?: number | null;
    assigneeName?: string | null; createdAt?: string;
    sourceEntityType?: string | null; sourceEntityId?: string | null;
  }) | undefined;

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate('/triage/board')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Tableau
        </Button>
        <h1 className="m-0 flex-1 text-lg font-semibold">{issue?.title ?? 'Incident'}</h1>
        {issue && (
          <Button size="sm" variant="outline" onClick={() => navigate(`/issues/${issue.id}`)}>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Fiche complète
          </Button>
        )}
      </header>

      {loading && <TriageLoading label="Chargement de l’incident" />}
      {error && !loading && <TriageError message={error} onRetry={load} />}

      {issue && !loading && !error && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={(PRIORITY_VARIANT[issue.priority] ?? 'secondary') as never}>
              {issuePriorityLabelFr(issue.priority)}
            </Badge>
            <Badge variant="secondary">{STATUS_LABEL[issue.status] ?? 'Inconnu'}</Badge>
            {issue.category && (
              <Badge variant="muted">{issueCategoryLabelFr(issue.category)}</Badge>
            )}
            {issue.latched && (
              <Badge variant="outline" className="gap-1">
                <Lock className="h-3 w-3" aria-hidden="true" /> verrouillé
              </Badge>
            )}
            {issue.isNoise && (
              <Badge variant="outline" className="gap-1">
                <EyeOff className="h-3 w-3" aria-hidden="true" /> écarté
              </Badge>
            )}
            <SlaPill
              deadline={issue.slaDeadline ?? null}
              breached={!!issue.slaBreach}
            />
            <span className="text-sm text-muted-foreground">
              ouvert {timeAgo(issue.createdAt)}
              {issue.assigneeName && issue.assigneeName.trim().length > 1 ? ` · ${issue.assigneeName}` : ' · non assigné'}
            </span>
          </div>

          {issue.description && (
            <Card className="p-4 text-sm">{issue.description}</Card>
          )}

          {issue.isNoise && issue.noiseReason && (
            <Card className="border-warning p-3 text-sm">
              <strong>Écarté comme bruit.</strong> {issue.noiseReason}
            </Card>
          )}

          <StatGrid>
            <StatTile
              label="Confiance"
              value={`${issue.signalScore ?? 0}/100`}
              sub={pluralFr(issue.signalCount ?? 0, 'signal', 'signaux')}
            />
            <StatTile label="Première réponse" value={fmtDuration(issue.timeToFirstResponseMins)} />
            <StatTile label="Temps de résolution" value={fmtDuration(issue.timeToResolutionMins)} />
            <StatTile label="Incidents liés ouverts" value={ctx!.siblingIssues.length} />
          </StatGrid>

          {ctx!.issueTypeDef && (
            <Card className="p-4">
              <h2 className="mb-2 mt-0 text-[15px] font-semibold">Pourquoi cet incident a été déclenché</h2>
              <p className="mb-3 mt-0 text-sm text-muted-foreground">
                <strong>{ctx!.issueTypeDef.name}</strong> démarre à {ctx!.issueTypeDef.baseConfidence}/100 de confiance
                pour un seul signal, et gagne en confiance à mesure que des signaux corroborants arrivent.
                {ctx!.issueTypeDef.latched
                  ? ' Il est verrouillé : il décrit un fait déjà survenu, donc il ne se résout jamais automatiquement et ne peut pas être écarté comme bruit.'
                  : ' Il est déverrouillé : il se résout automatiquement lorsque la condition sous-jacente disparaît.'}
                {ctx!.issueTypeDef.slaMinutes
                  ? ` Résolution cible : ${fmtDuration(ctx!.issueTypeDef.slaMinutes)}.`
                  : ''}
              </p>
              <div className="max-w-[260px]">
                <ConfidenceMeter score={issue.signalScore ?? 0} signalCount={issue.signalCount} />
              </div>
            </Card>
          )}

          <Card className="p-4">
            <h2 className="mb-3 mt-0 flex items-center gap-2 text-[15px] font-semibold">
              <Radio className="h-4 w-4" aria-hidden="true" /> Signaux contributifs
            </h2>
            {ctx!.signals.length === 0
              ? <TriageEmpty title="Aucun signal attaché" hint="Cet incident a été créé manuellement." />
              : (
                <div className="grid gap-1.5">
                  {ctx!.signals.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-2.5 rounded-md border border-border px-2.5 py-1.5 text-sm"
                    >
                      <Badge variant="outline">{issuePriorityLabelFr(s.priority)}</Badge>
                      <code className="flex-1 text-xs">{s.eventType}</code>
                      <span className="text-xs text-muted-foreground">{timeAgo(s.occurredAt)}</span>
                    </div>
                  ))}
                </div>
              )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-1 mt-0 text-[15px] font-semibold">
              Autres incidents ouverts sur cette entité ({issueSourceTypeLabelFr(issue.sourceEntityType)})
            </h2>
            <p className="mb-3 mt-0 text-sm text-muted-foreground">
              Est-ce le seul problème, ou y en a-t-il plusieurs ?
            </p>
            {ctx!.siblingIssues.length === 0
              ? <TriageEmpty title="Rien d’autre d’ouvert" hint="C’est le seul incident ouvert sur cette entité." />
              : (
                <div className="grid gap-1.5">
                  {ctx!.siblingIssues.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => navigate(`/triage/issues/${s.id}`)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-transparent px-2.5 py-2 text-left text-foreground hover:bg-primary/10"
                    >
                      <Badge variant={(PRIORITY_VARIANT[s.priority] ?? 'secondary') as never}>
                        {issuePriorityLabelFr(s.priority)}
                      </Badge>
                      <span className="flex-1 text-sm">{s.title}</span>
                      <span className="text-xs text-muted-foreground">{timeAgo(s.createdAt)}</span>
                    </button>
                  ))}
                </div>
              )}
          </Card>

          <Card className="flex flex-wrap gap-2 p-3">
            <Button
              size="sm" disabled={acting || issue.status === 'in_progress'}
              onClick={() => act(() => triageApi.batchTransition([issue.id], 'in_progress'))}
            >
              Prendre en charge
            </Button>
            <Button
              size="sm" variant="outline" disabled={acting || issue.status === 'resolved'}
              onClick={() => act(() => triageApi.batchTransition([issue.id], 'resolved', 'Résolu depuis la fiche de triage'))}
            >
              Résoudre
            </Button>
            <Button
              size="sm" variant="outline"
              disabled={acting || !!issue.latched}
              title={issue.latched ? 'Les incidents de sécurité verrouillés ne peuvent pas être écartés comme bruit' : undefined}
              onClick={() => act(() => triageApi.batchDismissNoise([issue.id]))}
            >
              Écarter comme bruit
            </Button>
          </Card>
        </>
      )}
    </div>
  );
}
