'use client';

import { ChevronDown, Lightbulb, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { CampaignStatusBadge } from '@/app/_components/campaign-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getBrief } from '@/lib/data/briefs';
import { getCampaignForRun } from '@/lib/data/campaigns';
import { getCreativeSet } from '@/lib/data/creatives';
import {
  addClientKnowledgeFact,
  deleteKnowledgeFact,
  listKnowledgeFacts,
  updateKnowledgeFact,
} from '@/lib/data/knowledge';
import { getPlan } from '@/lib/data/plans';
import { listRuns } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** What Alias knows about the workspace's business, and its runs with their outputs. */
async function readHistory() {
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
      return { run, campaign, brief, plan, creatives };
    }),
  );
  return { organisationId: selectedOrganisationId, facts, runs: withOutputs.reverse() };
}

/**
 * Knowledge and history (`/app/history`): editable business facts and expandable past runs with
 * their brief, plan, creatives, and campaign summary. Primary: **Start a new chat** (D5).
 */
export function ClientHistory() {
  const t = useTranslations('clientHistory');
  const format = useFormatter();
  const screen = useDemoQuery(readHistory, []);

  const [newFact, setNewFact] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { organisationId, facts, runs } = screen.data;

  async function handleAddFact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const statement = newFact.trim();
    if (!statement || adding) return;
    setAdding(true);
    try {
      await addClientKnowledgeFact({ organisationId, statement });
      setNewFact('');
      toast.success(t('factAdded'));
    } catch {
      toast.error(t('factError'));
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveEdit(factId: string) {
    const statement = editingText.trim();
    if (!statement || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateKnowledgeFact({ factId, statement });
      setEditingId(null);
      setEditingText('');
      toast.success(t('factUpdated'));
    } catch {
      toast.error(t('factError'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteFact(factId: string) {
    try {
      await deleteKnowledgeFact({ factId });
      toast.success(t('factDeleted'));
    } catch {
      toast.error(t('factError'));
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
            className="flex-1"
          />
          <Button type="submit" variant="outline" loading={adding} disabled={newFact.trim() === ''}>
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
            {runs.map(({ run, campaign, brief, plan, creatives }) => {
              const isExpanded = expandedRunId === run.id;
              return (
                <li key={run.id}>
                  <Card size="sm">
                    <CardContent className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-medium">{t('runTitle', { number: run.number })}</h3>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-muted-foreground">
                            {t('stage', { stage: run.stage })}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedRunId(isExpanded ? null : run.id)}
                          >
                            {isExpanded ? t('hideDetails') : t('showDetails')}
                            <ChevronDown
                              aria-hidden="true"
                              className={`size-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                            />
                          </Button>
                        </div>
                      </div>
                      {campaign ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/app/campaigns/${campaign.id}`}
                            className="rounded-sm underline underline-offset-4"
                          >
                            {campaign.name}
                          </Link>
                          <CampaignStatusBadge status={campaign.status} />
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{t('noCampaign')}</p>
                      )}
                      {isExpanded ? (
                        <dl className="mt-2 grid gap-3 border-t border-border pt-3 text-sm sm:grid-cols-3">
                          <div>
                            <dt className="text-xs text-muted-foreground">{t('runBrief')}</dt>
                            <dd>{brief ? brief.offer : t('notAvailable')}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">{t('runBudget')}</dt>
                            <dd>
                              {plan ? (
                                <Money amount={plan.total} />
                              ) : brief ? (
                                <Money amount={brief.budget} />
                              ) : (
                                t('notAvailable')
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">{t('runCreatives')}</dt>
                            <dd>
                              {creatives
                                ? t('creativesCount', { count: creatives.creatives.length })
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
