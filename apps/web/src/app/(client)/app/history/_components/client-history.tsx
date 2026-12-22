'use client';

import {
  type BriefDto,
  type Campaign,
  KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH,
  type KnowledgeSource,
  type RunStage,
} from '@alias/contracts';
import { ChevronDown, Lightbulb, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { PageNotFound } from '@/components/shell/page-not-found';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkspaces } from '@/components/workspace-provider';
import {
  createKnowledgeFact,
  deleteKnowledgeFact,
  fetchKnowledgeFacts,
  updateKnowledgeFact,
} from '@/lib/admin-facts-api';
import { fetchLatestBrief } from '@/lib/briefs-api';
import { fetchClientCampaigns, isApiUuid } from '@/lib/client-campaigns-api';
import { getBrief } from '@/lib/data/briefs';
import { getCampaignForRun } from '@/lib/data/campaigns';
import { getCreativeSet } from '@/lib/data/creatives';
import {
  addClientKnowledgeFact,
  deleteKnowledgeFact as deleteDemoKnowledgeFact,
  listKnowledgeFacts,
  updateKnowledgeFact as updateDemoKnowledgeFact,
} from '@/lib/data/knowledge';
import { getPlan } from '@/lib/data/plans';
import { listRuns } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { fetchLatestPlan } from '@/lib/plans-api';

const SEEDED_FLAG_KEY = 'alias-demo:e2e-seeded';

type HistoryFactItem = {
  id: string;
  statement: string;
  source: KnowledgeSource;
  learnedAt: string;
};

type HistoryRunItem = {
  id: string;
  number: number;
  stage: RunStage;
  campaign: {
    id: string;
    href: string;
    name: string;
    status?: Campaign['status'];
  } | null;
  brief: { offer: string; budget: number } | null;
  planTotal: number | null;
  creativesCount: number | null;
};

type ClientHistoryContentProps = {
  facts: readonly HistoryFactItem[];
  runs: readonly HistoryRunItem[];
  addDisabled?: boolean;
  onAddFact: (statement: string) => Promise<void>;
  onUpdateFact: (factId: string, statement: string) => Promise<void>;
  onDeleteFact: (factId: string) => Promise<void>;
};

function ClientHistoryContent({
  facts,
  runs,
  addDisabled = false,
  onAddFact,
  onUpdateFact,
  onDeleteFact,
}: ClientHistoryContentProps) {
  const t = useTranslations('clientHistory');
  const format = useFormatter();

  const [newFact, setNewFact] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  const addSubmittingRef = useRef(false);
  const editSubmittingRef = useRef(false);
  const deletingRef = useRef<string | null>(null);

  async function handleAddFact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const statement = newFact.trim();
    if (
      addDisabled ||
      !statement ||
      statement.length > KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH ||
      addSubmittingRef.current
    ) {
      if (statement.length > KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH) {
        toast.error(t('factError'));
      }
      return;
    }
    addSubmittingRef.current = true;
    setAdding(true);
    try {
      await onAddFact(statement);
      setNewFact('');
      toast.success(t('factAdded'));
    } catch {
      toast.error(t('factError'));
    } finally {
      addSubmittingRef.current = false;
      setAdding(false);
    }
  }

  async function handleSaveEdit(factId: string) {
    const statement = editingText.trim();
    if (
      !statement ||
      statement.length > KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH ||
      editSubmittingRef.current
    ) {
      if (statement.length > KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH) {
        toast.error(t('factError'));
      }
      return;
    }
    editSubmittingRef.current = true;
    setSavingEdit(true);
    try {
      await onUpdateFact(factId, statement);
      setEditingId(null);
      setEditingText('');
      toast.success(t('factUpdated'));
    } catch {
      toast.error(t('factError'));
    } finally {
      editSubmittingRef.current = false;
      setSavingEdit(false);
    }
  }

  async function handleDeleteFact(factId: string) {
    if (deletingRef.current === factId) return;
    deletingRef.current = factId;
    setDeletingId(factId);
    try {
      await onDeleteFact(factId);
      if (editingId === factId) {
        setEditingId(null);
        setEditingText('');
      }
      toast.success(t('factDeleted'));
    } catch {
      toast.error(t('factError'));
    } finally {
      deletingRef.current = null;
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="facts-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="facts-title" className="text-lg font-semibold">
            {t('factsTitle')}
          </h2>
          <Link href="/app/chat" className={buttonVariants()}>
            {t('newChat')}
          </Link>
        </div>

        <form onSubmit={handleAddFact} className="flex flex-col gap-2 sm:flex-row">
          <Label htmlFor="new-knowledge-fact" className="sr-only">
            {t('addFactLabel')}
          </Label>
          <Input
            id="new-knowledge-fact"
            value={newFact}
            onChange={(event) => setNewFact(event.target.value)}
            placeholder={t('addFactPlaceholder')}
            disabled={addDisabled}
            className="flex-1"
          />
          <Button
            type="submit"
            variant="outline"
            loading={adding}
            disabled={addDisabled || newFact.trim() === ''}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('addFact')}
          </Button>
        </form>

        {facts.length === 0 ? (
          <EmptyState icon={Lightbulb} title={t('noFactsTitle')} description={t('noFacts')} />
        ) : (
          <Card>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {facts.map((fact) => {
                  const isEditing = editingId === fact.id;
                  const isDeleting = deletingId === fact.id;
                  return (
                    <li key={fact.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                      {isEditing ? (
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input
                            aria-label={t('editFactLabel')}
                            value={editingText}
                            onChange={(event) => setEditingText(event.target.value)}
                            className="flex-1"
                          />
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              loading={savingEdit}
                              disabled={editingText.trim() === ''}
                              onClick={() => void handleSaveEdit(fact.id)}
                            >
                              {t('save')}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={savingEdit}
                              onClick={() => setEditingId(null)}
                            >
                              {t('cancel')}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <p>{fact.statement}</p>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              aria-label={t('editFact')}
                              disabled={isDeleting}
                              onClick={() => {
                                setEditingId(fact.id);
                                setEditingText(fact.statement);
                              }}
                            >
                              <Pencil aria-hidden="true" className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              aria-label={t('deleteFact')}
                              loading={isDeleting}
                              onClick={() => void handleDeleteFact(fact.id)}
                            >
                              <Trash2
                                aria-hidden="true"
                                className="size-3.5 text-muted-foreground"
                              />
                            </Button>
                          </div>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <Badge variant="neutral">{t('source', { source: fact.source })}</Badge>
                        <span>
                          {t('learned', {
                            date: format.dateTime(new Date(fact.learnedAt), {
                              dateStyle: 'medium',
                            }),
                          })}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )}
      </section>

      <section aria-labelledby="runs-title" className="flex flex-col gap-3">
        <h2 id="runs-title" className="text-lg font-semibold">
          {t('runsTitle')}
        </h2>
        {runs.length === 0 ? (
          <EmptyState icon={Repeat} title={t('noRunsTitle')} description={t('noRuns')} />
        ) : (
          <ul className="flex flex-col gap-3">
            {runs.map((item) => {
              const isExpanded = expandedRunId === item.id;
              return (
                <li key={item.id}>
                  <Card size="sm">
                    <CardContent className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-medium">{t('runTitle', { number: item.number })}</h3>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-muted-foreground">
                            {t('stage', { stage: item.stage })}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedRunId(isExpanded ? null : item.id)}
                          >
                            {isExpanded ? t('hideDetails') : t('showDetails')}
                            <ChevronDown
                              aria-hidden="true"
                              className={`size-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                            />
                          </Button>
                        </div>
                      </div>
                      {item.campaign ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={item.campaign.href}
                            className="rounded-sm underline underline-offset-4"
                          >
                            {item.campaign.name}
                          </Link>
                          {item.campaign.status ? (
                            <CampaignStatusBadge status={item.campaign.status} />
                          ) : null}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{t('noCampaign')}</p>
                      )}
                      {isExpanded ? (
                        <dl className="mt-2 grid gap-3 border-t border-border pt-3 text-sm sm:grid-cols-3">
                          <div>
                            <dt className="text-xs text-muted-foreground">{t('runBrief')}</dt>
                            <dd>{item.brief ? item.brief.offer : t('notAvailable')}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">{t('runBudget')}</dt>
                            <dd>
                              {item.planTotal !== null ? (
                                <Money amount={item.planTotal} />
                              ) : item.brief ? (
                                <Money amount={item.brief.budget} />
                              ) : (
                                t('notAvailable')
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">{t('runCreatives')}</dt>
                            <dd>
                              {item.creativesCount !== null
                                ? t('creativesCount', { count: item.creativesCount })
                                : t('notAvailable')}
                            </dd>
                          </div>
                        </dl>
                      ) : null}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

type RealHistoryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; facts: HistoryFactItem[]; runs: HistoryRunItem[] };

function mapBriefToSummary(brief: BriefDto | null): { offer: string; budget: number } | null {
  if (!brief) return null;
  return { offer: brief.offer, budget: brief.budget };
}

function RealClientHistory() {
  const t = useTranslations('clientHistory');
  const workspaces = useWorkspaces();

  const [state, setState] = useState<RealHistoryState>({ status: 'loading' });
  const reqRef = useRef(0);

  const selectedOrganisationId = workspaces.selectedOrganisationId;

  const loadHistory = useCallback(async () => {
    if (workspaces.status === 'loading') return;
    if (workspaces.status === 'error') {
      setState({ status: 'error' });
      return;
    }
    if (!selectedOrganisationId) {
      setState({ status: 'ready', facts: [], runs: [] });
      return;
    }

    const reqId = ++reqRef.current;
    setState({ status: 'loading' });
    try {
      const [facts, campaigns] = await Promise.all([
        fetchKnowledgeFacts(selectedOrganisationId),
        fetchClientCampaigns(selectedOrganisationId),
      ]);
      const [briefs, plans] = await Promise.all([
        Promise.all(
          campaigns.map((campaign) =>
            fetchLatestBrief(selectedOrganisationId, campaign.id).catch(() => null),
          ),
        ),
        Promise.all(
          campaigns.map((campaign) =>
            fetchLatestPlan(selectedOrganisationId, campaign.id).catch(() => null),
          ),
        ),
      ]);
      if (reqId !== reqRef.current) return;

      const runs: HistoryRunItem[] = campaigns.map((campaign, index) => ({
        id: campaign.id,
        number: campaign.number,
        stage: campaign.stage,
        campaign: {
          id: campaign.id,
          href: `/app/campaigns/${campaign.id}?org=${selectedOrganisationId}`,
          name: campaign.name,
        },
        brief: mapBriefToSummary(briefs[index] ?? null),
        planTotal: plans[index]?.totalPoisha ?? null,
        creativesCount: null,
      }));
      setState({ status: 'ready', facts, runs });
    } catch {
      if (reqId !== reqRef.current) return;
      setState({ status: 'error' });
    }
  }, [workspaces.status, selectedOrganisationId]);

  useEffect(() => {
    void loadHistory();
    return () => {
      reqRef.current += 1;
    };
  }, [loadHistory]);

  if (workspaces.invalidRequestedOrganisation) {
    return <PageNotFound />;
  }

  if (workspaces.status === 'loading' || state.status === 'loading') {
    return <LoadingState />;
  }

  if (workspaces.status === 'error' || state.status === 'error') {
    return (
      <ErrorState
        message={t('loadError')}
        onRetry={() => {
          if (workspaces.status === 'error') {
            workspaces.retry();
          } else {
            void loadHistory();
          }
        }}
      />
    );
  }

  return (
    <ClientHistoryContent
      facts={state.facts}
      runs={state.runs}
      addDisabled={!selectedOrganisationId}
      onAddFact={async (statement) => {
        if (!selectedOrganisationId) return;
        const created = await createKnowledgeFact(selectedOrganisationId, { statement });
        setState((prev) =>
          prev.status === 'ready'
            ? {
                ...prev,
                facts: [created, ...prev.facts.filter((item) => item.id !== created.id)],
              }
            : prev,
        );
      }}
      onUpdateFact={async (factId, statement) => {
        if (!selectedOrganisationId) return;
        const updated = await updateKnowledgeFact(selectedOrganisationId, factId, { statement });
        setState((prev) =>
          prev.status === 'ready'
            ? {
                ...prev,
                facts: prev.facts.map((item) => (item.id === updated.id ? updated : item)),
              }
            : prev,
        );
      }}
      onDeleteFact={async (factId) => {
        if (!selectedOrganisationId) return;
        await deleteKnowledgeFact(selectedOrganisationId, factId);
        setState((prev) =>
          prev.status === 'ready'
            ? { ...prev, facts: prev.facts.filter((item) => item.id !== factId) }
            : prev,
        );
      }}
    />
  );
}

/** Legacy demo-store read for seeded mock checkpoints (`e2e/client-results.spec.ts`) until issue 152. */
async function readDemoHistory() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  const [facts, runs] = await Promise.all([
    listKnowledgeFacts(selectedOrganisationId),
    listRuns(selectedOrganisationId),
  ]);
  const withOutputs = await Promise.all(
    runs.map(async (run) => {
      const [campaign, brief, plan, creatives] = await Promise.all([
        getCampaignForRun(run.id),
        getBrief(run.id),
        getPlan(run.id),
        getCreativeSet(run.id),
      ]);
      return {
        id: run.id,
        number: run.number,
        stage: run.stage,
        campaign: campaign
          ? {
              id: campaign.id,
              href: `/app/campaigns/${campaign.id}`,
              name: campaign.name,
              status: campaign.status,
            }
          : null,
        brief: brief ? { offer: brief.offer, budget: brief.budget } : null,
        planTotal: plan ? plan.total : null,
        creativesCount: creatives ? creatives.creatives.length : null,
      } satisfies HistoryRunItem;
    }),
  );
  return { organisationId: selectedOrganisationId, facts, runs: withOutputs.reverse() };
}

function LegacyDemoClientHistory() {
  const t = useTranslations('clientHistory');
  const screen = useDemoQuery(readDemoHistory, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { organisationId, facts, runs } = screen.data;

  return (
    <ClientHistoryContent
      facts={facts}
      runs={runs}
      onAddFact={async (statement) => {
        await addClientKnowledgeFact({ organisationId, statement });
      }}
      onUpdateFact={async (factId, statement) => {
        await updateDemoKnowledgeFact({ factId, statement });
      }}
      onDeleteFact={async (factId) => {
        await deleteDemoKnowledgeFact({ factId });
      }}
    />
  );
}

function ClientHistoryInner() {
  const searchParams = useSearchParams();
  const requestedOrg = searchParams.get('org');
  const [mode, setMode] = useState<'pending' | 'real' | 'demo'>('pending');

  useEffect(() => {
    if (requestedOrg !== null && !isApiUuid(requestedOrg)) {
      setMode('demo');
      return;
    }
    const isSeededDemo =
      requestedOrg === null &&
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(SEEDED_FLAG_KEY) === 'yes';
    setMode(isSeededDemo ? 'demo' : 'real');
  }, [requestedOrg]);

  if (mode === 'pending') return <LoadingState />;
  if (mode === 'demo') return <LegacyDemoClientHistory />;
  return <RealClientHistory />;
}

/**
 * Knowledge and history (`/app/history`): uses real Knowledge Facts, Campaigns, and Briefs APIs
 * for signed-in clients, while preserving seeded legacy demo checkpoints until issue 152.
 */
export function ClientHistory() {
  return (
    <Suspense fallback={<LoadingState />}>
      <ClientHistoryInner />
    </Suspense>
  );
}
