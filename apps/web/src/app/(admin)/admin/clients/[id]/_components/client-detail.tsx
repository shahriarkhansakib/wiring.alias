'use client';

import type { CampaignDto, CampaignStep, Organisation } from '@alias/contracts';
import { ArrowLeft, Building2, Megaphone } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { PageNotFound } from '@/components/shell/page-not-found';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { initialsOf } from '@/lib/initials';
import { fetchOrganisation, fetchOrganisationCampaigns } from '@/lib/organisations-api';

type LoadState =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'ready'; organisation: Organisation; campaigns: CampaignDto[] };

function stepBadgeVariant(step: CampaignStep): 'success' | 'info' | 'neutral' {
  if (step === 'live') return 'success';
  if (step === 'creatives' || step === 'budget') return 'info';
  return 'neutral';
}

/**
 * Admin Client Profile (`/admin/clients/[id]`): reads real organisation and campaign records
 * from `/api/v1/organisations/{id}` and `/api/v1/organisations/{id}/campaigns`.
 */
export function ClientDetail({ organisationId }: { organisationId: string }) {
  const t = useTranslations('adminClient');
  const campaignT = useTranslations('clientCampaigns');
  const format = useFormatter();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` triggers manual retries.
  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    fetchOrganisation(organisationId)
      .then(async (organisation) => {
        if (cancelled) return;
        if (!organisation) {
          setState({ status: 'not_found' });
          return;
        }
        const campaigns = await fetchOrganisationCampaigns(organisation.id);
        if (cancelled) return;
        setState({ status: 'ready', organisation, campaigns });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [organisationId, attempt]);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'not_found') return <PageNotFound />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={retry} />;
  }

  const { organisation, campaigns } = state;
  const campaignWorkspaceHref = `/admin/campaign?client=${organisation.id}`;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Link
            href="/admin/clients"
            className="mb-1 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>{t('backToClients')}</span>
          </Link>
          <div className="flex min-w-0 items-center gap-3">
            <Avatar aria-hidden="true" className="size-10 shrink-0">
              <AvatarFallback>{initialsOf(organisation.name)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h1 className="break-words text-2xl font-semibold tracking-tight">
                {organisation.name}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('createdSubtitle', {
                  date: format.dateTime(new Date(organisation.createdAt), { dateStyle: 'medium' }),
                })}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={campaignWorkspaceHref} className={buttonVariants()}>
            {t('openCampaign')}
          </Link>
        </div>
      </div>

      {/* Two-column layout: Profile details + Campaigns */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 aria-hidden="true" className="size-4 text-muted-foreground" />
              <h2>{t('profileTitle')}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col gap-4 text-sm">
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{t('workspaceNameLabel')}</dt>
                <dd className="break-words font-medium text-foreground">{organisation.name}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{t('createdAtLabel')}</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {format.dateTime(new Date(organisation.createdAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{t('updatedAtLabel')}</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {format.dateTime(new Date(organisation.updatedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{t('campaignsCountLabel')}</dt>
                <dd className="font-medium text-foreground tabular-nums">{campaigns.length}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone aria-hidden="true" className="size-4 text-muted-foreground" />
              <h2>{t('campaignsTitle')}</h2>
            </CardTitle>
            <Badge variant="neutral">{campaigns.length}</Badge>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title={t('campaignsEmptyTitle')}
                description={t('campaignsEmptyDescription')}
              />
            ) : (
              <ul className="flex flex-col gap-2.5">
                {campaigns.map((campaign) => (
                  <li
                    key={campaign.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium text-foreground">{campaign.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t('campaignRunMeta', {
                          number: campaign.number,
                          date: format.dateTime(new Date(campaign.createdAt), {
                            dateStyle: 'medium',
                          }),
                        })}
                      </p>
                    </div>
                    <Badge variant={stepBadgeVariant(campaign.step)}>
                      {campaignT(`table.steps.${campaign.step}`)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
