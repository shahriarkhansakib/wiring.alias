'use client';

import { BookOpen } from 'lucide-react';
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
import { getOrganisationConversation } from '@/lib/data/conversations';
import { listKnowledgeFacts } from '@/lib/data/knowledge';
import { getMetaConnection } from '@/lib/data/meta';
import { getOrganisation, listStaff } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';

async function readClient(organisationId: string) {
  const organisation = await getOrganisation(organisationId);
  // `RecordAccess` already showed "not found"; this is only the moment after a reset.
  if (!organisation) return null;
  const [run, conversation, campaigns, facts, meta, staff] = await Promise.all([
    getCurrentRun(organisationId),
    getOrganisationConversation(organisationId),
    listCampaigns(organisationId),
    listKnowledgeFacts(organisationId),
    getMetaConnection(organisationId),
    listStaff(),
  ]);
  const brief = run ? await getBrief(run.id) : null;
  return { organisation, run, brief, conversation, campaigns, facts, meta, staff };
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
  const format = useFormatter();
  const client = useDemoQuery(() => readClient(organisationId), [organisationId]);

  if (client.status === 'loading' || client.data === null) return <LoadingState />;
  if (client.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={client.retry} />;

  const { organisation, run, brief, conversation, campaigns, facts, meta, staff } = client.data;
  const staffNames = assignedStaffNames(organisation.assignedStaffIds, staff);
  const inboxHref = conversation ? `/admin/inbox?conversation=${conversation.id}` : '/admin/inbox';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{organisation.name}</h1>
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
        <TabsList aria-label={t('tabsLabel')}>
          <TabsTrigger value="overview">{t('tabs.overview')}</TabsTrigger>
          <TabsTrigger value="knowledge">{t('tabs.knowledge')}</TabsTrigger>
          <TabsTrigger value="meta">{t('tabs.meta')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 md:grid-cols-3">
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
