'use client';

import { Lightbulb, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { CampaignStatusBadge } from '@/app/(client)/app/_components/campaign-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import { getCampaignForRun } from '@/lib/data/campaigns';
import { listKnowledgeFacts } from '@/lib/data/knowledge';
import { listRuns } from '@/lib/data/runs';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** What Alias knows about the workspace's business, and its runs with their campaigns. */
async function readHistory() {
  const { selectedOrganisationId } = await getSession();
  if (!selectedOrganisationId) return null;
  const [facts, runs] = await Promise.all([
    listKnowledgeFacts(selectedOrganisationId),
    listRuns(selectedOrganisationId),
  ]);
  const withCampaigns = await Promise.all(
    runs.map(async (run) => ({ run, campaign: await getCampaignForRun(run.id) })),
  );
  return { facts, runs: withCampaigns.reverse() };
}

/**
 * Knowledge and history (`/app/history`), read-only: the facts Alias learned (each with where it
 * learned it) and every run, newest first, with its campaign. Primary: **Start a new chat** (D5).
 * Editing a fact and opening a past run's outputs are Later.
 */
export function ClientHistory() {
  const t = useTranslations('clientHistory');
  const format = useFormatter();
  const screen = useDemoQuery(readHistory, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { facts, runs } = screen.data;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/app/chat" className={buttonVariants()}>
          {t('newChat')}
        </Link>
      </div>

      <section aria-labelledby="facts-title" className="flex flex-col gap-3">
        <h2 id="facts-title" className="text-lg font-semibold">
          {t('factsTitle')}
        </h2>
        {facts.length === 0 ? (
          <EmptyState icon={Lightbulb} title={t('noFactsTitle')} description={t('noFacts')} />
        ) : (
          <Card>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {facts.map((fact) => (
                  <li key={fact.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                    <p>{fact.statement}</p>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <Badge variant="neutral">{t('source', { source: fact.source })}</Badge>
                      <span>
                        {t('learned', {
                          date: format.dateTime(new Date(fact.learnedAt), { dateStyle: 'medium' }),
                        })}
                      </span>
                    </div>
                  </li>
                ))}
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
            {runs.map(({ run, campaign }) => (
              <li key={run.id}>
                <Card size="sm">
                  <CardContent className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-medium">{t('runTitle', { number: run.number })}</h3>
                      <span className="text-sm text-muted-foreground">
                        {t('stage', { stage: run.stage })}
                      </span>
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
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
