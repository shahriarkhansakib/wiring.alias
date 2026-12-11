'use client';

import { ArrowLeft, BookOpen, Check, Circle, CircleDot, Clock } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { assignedStaffNames } from '@/app/(admin)/admin/_components/staff-names';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getBrief } from '@/lib/data/briefs';
import { listCampaigns } from '@/lib/data/campaigns';
import { getClientFacts } from '@/lib/data/client-facts';
import { getOrganisationConversation } from '@/lib/data/conversations';
import { listKnowledgeFacts } from '@/lib/data/knowledge';
import { getMetaConnection } from '@/lib/data/meta';
import { getOrganisation, listStaff } from '@/lib/data/organisations';
import { getCurrentRun, getRunLifecycle, type LifecycleStage } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { ClientFactsTab } from './client-facts-tab';

async function readClient(organisationId: string) {
  const organisation = await getOrganisation(organisationId);
  // `RecordAccess` already showed "not found"; this is only the moment after a reset.
  if (!organisation) return null;
  const [run, lifecycle, conversation, campaigns, facts, clientFacts, meta, staff] =
    await Promise.all([
      getCurrentRun(organisationId),
      getRunLifecycle(organisationId),
      getOrganisationConversation(organisationId),
      listCampaigns(organisationId),
      listKnowledgeFacts(organisationId),
      getClientFacts(organisationId),
      getMetaConnection(organisationId),
      listStaff(),
    ]);
  const brief = run ? await getBrief(run.id) : null;
  return {
    organisation,
    run,
    lifecycle,
    brief,
    conversation,
    campaigns,
    facts,
    clientFacts,
    meta,
    staff,
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3 text-sm">{children}</CardContent>
    </Card>
  );
}

/**
 * A client's detail, read-only: **Open conversation** (→ the inbox, D5) and three `Tabs`:
 * Overview (current run, its brief, campaigns), Knowledge base and Meta connection.
 */
export function ClientDetail({ organisationId }: { organisationId: string }) {
  const t = useTranslations('adminClient');
  const labels = useTranslations('adminLabels');
  const approvalLabels = useTranslations('approvalStatus');
  const format = useFormatter();
  const client = useDemoQuery(() => readClient(organisationId), [organisationId]);

  if (client.status === 'loading' || client.data === null) return <LoadingState />;
  if (client.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={client.retry} />;

  const {
    organisation,
    run,
    lifecycle,
    brief,
    conversation,
    campaigns,
    facts,
    clientFacts,
    meta,
    staff,
  } = client.data;
  const staffNames = assignedStaffNames(organisation.assignedStaffIds, staff);
  const inboxHref = conversation ? `/admin/inbox?conversation=${conversation.id}` : '/admin/inbox';

  function stageNote(item: LifecycleStage): string {
    switch (item.stage) {
      case 'intake':
        if (!item.conversationState) return t('lifecycleNotes.intakeStarted');
        return item.status === 'done'
          ? t('lifecycleNotes.intakeDone', {
              state: labels(`conversationState.${item.conversationState}`),
            })
          : t('lifecycleNotes.intakeCurrent', {
              state: labels(`conversationState.${item.conversationState}`),
            });
      case 'brief':
        return item.version !== null && item.approvalStatus
          ? t('lifecycleNotes.outputVersion', {
              version: item.version,
              status: approvalLabels(item.approvalStatus),
            })
          : t('lifecycleNotes.noBrief');
      case 'plan':
        return item.version !== null && item.approvalStatus
          ? t('lifecycleNotes.outputVersion', {
              version: item.version,
              status: approvalLabels(item.approvalStatus),
            })
          : t('lifecycleNotes.noPlan');
      case 'creatives':
        return item.version !== null && item.approvalStatus
          ? t('lifecycleNotes.outputVersion', {
              version: item.version,
              status: approvalLabels(item.approvalStatus),
            })
          : t('lifecycleNotes.noCreatives');
      case 'publishing': {
        const metaLabel = labels(`metaStatus.${item.metaStatus}`);
        return item.status === 'done'
          ? t('lifecycleNotes.campaignPublished', { meta: metaLabel })
          : t('lifecycleNotes.campaignPending', { meta: metaLabel });
      }
      case 'live':
        return item.campaignName && item.campaignStatus
          ? t('lifecycleNotes.campaignLive', {
              name: item.campaignName,
              status: t(`campaignStatus.${item.campaignStatus}`),
            })
          : t('lifecycleNotes.notLive');
      case 'results':
        return item.hasInsight
          ? t('lifecycleNotes.resultsDone')
          : t('lifecycleNotes.resultsPending');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Link
            href="/admin/clients"
            className="mb-1 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>{t('backToClients')}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{organisation.name}</h1>
            {run ? (
              <Badge variant="neutral">
                {t('runBadge', { number: run.number, stage: labels(`runStage.${run.stage}`) })}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {t('subtitle', { city: organisation.city, industry: organisation.industry })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('assignedLine', {
              names: staffNames.length > 0 ? staffNames.join(', ') : labels('unassigned'),
            })}
          </p>
        </div>
        <Link href={inboxHref} className={buttonVariants()}>
          {t('openConversation')}
        </Link>
      </div>

      <Tabs defaultValue="overview">
        <TabsList aria-label={t('tabsLabel')} className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">{t('tabs.overview')}</TabsTrigger>
          <TabsTrigger value="facts">{t('tabs.facts')}</TabsTrigger>
          <TabsTrigger value="knowledge">{t('tabs.knowledge')}</TabsTrigger>
          <TabsTrigger value="meta">{t('tabs.meta')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-3">
            <Section title={t('currentRun')}>
              <p>
                {run
                  ? t('runValue', { number: run.number, stage: labels(`runStage.${run.stage}`) })
                  : t('noRun')}
              </p>
            </Section>
            <Section title={t('brief')}>
              {brief ? (
                <>
                  <ApprovalStatusBadge status={brief.status} />
                  <Link
                    href={`/admin/briefs/${brief.id}`}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {t('openBrief', { version: brief.version })}
                  </Link>
                </>
              ) : (
                <p className="text-muted-foreground">{t('noBrief')}</p>
              )}
            </Section>
            <Section title={t('campaigns')}>
              {campaigns.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {campaigns.map((campaign) => (
                    <li key={campaign.id} className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/campaigns/${campaign.id}`}
                        className="rounded-sm underline-offset-4 hover:underline"
                      >
                        {campaign.name}
                      </Link>
                      <Badge variant={campaign.status === 'live' ? 'success' : 'neutral'}>
                        {t(`campaignStatus.${campaign.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">{t('noCampaigns')}</p>
              )}
            </Section>
          </div>

          {lifecycle ? (
            <section aria-labelledby="lifecycle-heading" className="flex flex-col gap-3">
              <h2 id="lifecycle-heading" className="text-base font-semibold">
                {t('lifecycleTitle')}
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {lifecycle.stages.map((item) => {
                  const Icon =
                    item.status === 'done' ? Check : item.status === 'current' ? CircleDot : Circle;
                  return (
                    <li key={item.stage}>
                      <Card
                        size="sm"
                        className={
                          item.status === 'current' ? 'h-full border-foreground/40' : 'h-full'
                        }
                      >
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                          <CardTitle className="flex items-center gap-2 text-sm">
                            <Icon
                              aria-hidden="true"
                              className={
                                item.status === 'pending'
                                  ? 'size-4 shrink-0 text-muted-foreground'
                                  : 'size-4 shrink-0 text-foreground'
                              }
                            />
                            <span>{labels(`runStage.${item.stage}`)}</span>
                          </CardTitle>
                          <Badge variant={item.status === 'done' ? 'success' : 'neutral'}>
                            {t(`lifecycleStatus.${item.status}`)}
                          </Badge>
                        </CardHeader>
                        <CardContent
                          className={
                            item.status === 'pending'
                              ? 'text-xs text-muted-foreground'
                              : 'text-xs text-foreground'
                          }
                        >
                          {stageNote(item)}
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : (
            <EmptyState icon={Clock} title={t('lifecycleEmptyTitle')} description={t('noRun')} />
          )}
        </TabsContent>

        <TabsContent value="facts">
          <ClientFactsTab clientFacts={clientFacts} conversationId={conversation?.id ?? null} />
        </TabsContent>

        <TabsContent value="knowledge">
          {facts.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {facts.map((fact) => (
                <li key={fact.id} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                  <span>{fact.statement}</span>
                  <Badge variant="neutral">{t(`source.${fact.source}`)}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={BookOpen}
              title={t('knowledgeEmptyTitle')}
              description={t('knowledgeEmptyDescription')}
            />
          )}
        </TabsContent>

        <TabsContent value="meta">
          <Section title={t('tabs.meta')}>
            <Badge variant={meta.status === 'connected' ? 'success' : 'neutral'}>
              {labels(`metaStatus.${meta.status}`)}
            </Badge>
            {meta.status === 'connected' ? (
              <dl className="grid gap-2">
                <div>
                  <dt className="text-muted-foreground">{t('adAccount')}</dt>
                  <dd>
                    {t('adAccountValue', {
                      name: meta.adAccountName ?? '',
                      id: meta.adAccountId ?? '',
                    })}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t('page')}</dt>
                  <dd>{meta.pageName}</dd>
                </div>
                {meta.connectedAt ? (
                  <div>
                    <dt className="text-muted-foreground">{t('connectedAt')}</dt>
                    <dd>{format.dateTime(new Date(meta.connectedAt), { dateStyle: 'medium' })}</dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-muted-foreground">{t('metaNotConnected')}</p>
            )}
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
