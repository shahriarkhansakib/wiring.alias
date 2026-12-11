'use client';

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Globe,
  Megaphone,
  MessagesSquare,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { assignedStaffNames } from '@/app/(admin)/admin/_components/staff-names';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
import { getCurrentRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { ClientFactsTab } from './client-facts-tab';

async function readClient(organisationId: string) {
  const organisation = await getOrganisation(organisationId);
  // `RecordAccess` already showed "not found"; this is only the moment after a reset.
  if (!organisation) return null;
  const [run, conversation, campaigns, facts, clientFacts, meta, staff] = await Promise.all([
    getCurrentRun(organisationId),
    getOrganisationConversation(organisationId),
    listCampaigns(organisationId),
    listKnowledgeFacts(organisationId),
    getClientFacts(organisationId),
    getMetaConnection(organisationId),
    listStaff(),
  ]);
  const brief = run ? await getBrief(run.id) : null;
  return { organisation, run, brief, conversation, campaigns, facts, clientFacts, meta, staff };
}

/**
 * Pure Client CRM Profile (`/admin/clients/[id]`): account-level data that persists across runs
 * (business profile, knowledge base, Meta ad account, campaign history, and structured Client
 * facts) without duplicating the active campaign workflow that lives in `/admin/campaign`.
 */
export function ClientDetail({ organisationId }: { organisationId: string }) {
  const t = useTranslations('adminClient');
  const labels = useTranslations('adminLabels');
  const format = useFormatter();
  const client = useDemoQuery(() => readClient(organisationId), [organisationId]);

  if (client.status === 'loading' || client.data === null) return <LoadingState />;
  if (client.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={client.retry} />;

  const { organisation, run, brief, conversation, campaigns, facts, clientFacts, meta, staff } =
    client.data;
  const staffNames = assignedStaffNames(organisation.assignedStaffIds, staff);
  const campaignWorkspaceHref = `/admin/campaign?client=${organisation.id}`;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="flex flex-col gap-1.5">
          <Link
            href="/admin/clients"
            className="mb-1 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>{t('backToClients')}</span>
          </Link>
          <div className="flex items-center gap-3">
            <Avatar aria-hidden="true" className="size-10 shrink-0">
              <AvatarFallback>{initialsOf(organisation.name)}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{organisation.name}</h1>
                {run ? (
                  <Badge variant="neutral">
                    {t('runBadge', { number: run.number, stage: labels(`runStage.${run.stage}`) })}
                  </Badge>
                ) : (
                  <Badge variant="neutral">{t('lifecycleEmptyTitle')}</Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {t('subtitle', { city: organisation.city, industry: organisation.industry })}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {conversation ? (
            <Link
              href={`/admin/inbox?conversation=${conversation.id}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              <MessagesSquare aria-hidden="true" />
              <span>{t('openConversation')}</span>
            </Link>
          ) : null}
          <Link href={campaignWorkspaceHref} className={buttonVariants()}>
            {t('openCampaign')}
          </Link>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList aria-label={t('tabsLabel')} className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">{t('tabs.overview')}</TabsTrigger>
          <TabsTrigger value="facts">{t('tabs.facts')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-2">
          {/* Two-column CRM Profile layout */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Left column (2/3): Business profile & Knowledge base */}
            <div className="flex flex-col gap-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 aria-hidden="true" className="size-4 text-muted-foreground" />
                    <h2>{t('profileTitle')}</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-4 text-sm sm:grid-cols-2">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted-foreground">{t('cityLabel')}</dt>
                      <dd className="font-medium text-foreground">{organisation.city}</dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted-foreground">{t('assignedStaffLabel')}</dt>
                      <dd className="font-medium text-foreground">
                        {staffNames.length > 0 ? staffNames.join(', ') : labels('unassigned')}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted-foreground">{t('currentRun')}</dt>
                      <dd className="font-medium text-foreground">
                        {run
                          ? t('runValue', {
                              number: run.number,
                              stage: labels(`runStage.${run.stage}`),
                            })
                          : t('lifecycleEmptyTitle')}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted-foreground">{t('budgetTitle')}</dt>
                      <dd className="font-medium text-foreground tabular-nums">
                        {brief ? (
                          <>
                            <Money amount={brief.budget} /> ·{' '}
                            {t('budgetDuration', { days: brief.durationDays })}
                          </>
                        ) : (
                          <span className="font-normal text-muted-foreground">
                            {t('budgetNotSet')}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5 sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">{t('industryLabel')}</dt>
                      <dd className="text-foreground">{organisation.industry}</dd>
                    </div>
                    {brief ? (
                      <div className="flex flex-col gap-0.5 sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">{t('offerLabel')}</dt>
                        <dd className="text-foreground">{brief.offer}</dd>
                      </div>
                    ) : null}
                  </dl>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BookOpen aria-hidden="true" className="size-4 text-muted-foreground" />
                    <h2>{t('tabs.knowledge')}</h2>
                  </CardTitle>
                  <Badge variant="neutral">{t('knowledgeCount', { count: facts.length })}</Badge>
                </CardHeader>
                <CardContent>
                  {facts.length > 0 ? (
                    <ul className="flex flex-col gap-2.5">
                      {facts.map((fact) => (
                        <li
                          key={fact.id}
                          className="flex flex-col items-start gap-1.5 rounded-lg border border-border bg-muted/20 p-3 text-sm"
                        >
                          <span className="text-foreground">{fact.statement}</span>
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
                </CardContent>
              </Card>
            </div>

            {/* Right column (1/3): Meta connection & Campaigns */}
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
                    <h2>{t('tabs.meta')}</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-3 text-sm">
                  <Badge variant={meta.status === 'connected' ? 'success' : 'neutral'}>
                    {labels(`metaStatus.${meta.status}`)}
                  </Badge>
                  {meta.status === 'connected' ? (
                    <dl className="grid w-full gap-3">
                      <div className="flex flex-col gap-0.5">
                        <dt className="text-xs text-muted-foreground">{t('adAccount')}</dt>
                        <dd className="font-medium text-foreground">
                          {t('adAccountValue', {
                            name: meta.adAccountName ?? '',
                            id: meta.adAccountId ?? '',
                          })}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <dt className="text-xs text-muted-foreground">{t('page')}</dt>
                        <dd className="text-foreground">{meta.pageName}</dd>
                      </div>
                      {meta.connectedAt ? (
                        <div className="flex flex-col gap-0.5">
                          <dt className="text-xs text-muted-foreground">{t('connectedAt')}</dt>
                          <dd className="text-foreground">
                            {format.dateTime(new Date(meta.connectedAt), { dateStyle: 'medium' })}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">{t('metaNotConnected')}</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Megaphone aria-hidden="true" className="size-4 text-muted-foreground" />
                    <h2>{t('campaigns')}</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-3 text-sm">
                  {campaigns.length > 0 ? (
                    <ul className="flex w-full flex-col gap-2.5">
                      {campaigns.map((campaign) => (
                        <li
                          key={campaign.id}
                          className="flex flex-col items-start gap-1.5 rounded-lg border border-border bg-muted/20 p-3"
                        >
                          <Link
                            href={`/admin/campaigns/${campaign.id}`}
                            className="font-medium text-foreground underline-offset-4 hover:underline"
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

                  <Link
                    href={campaignWorkspaceHref}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    <span>{t('openCampaignWorkspace')}</span>
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="facts" className="pt-2">
          <ClientFactsTab clientFacts={clientFacts} conversationId={conversation?.id ?? null} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
