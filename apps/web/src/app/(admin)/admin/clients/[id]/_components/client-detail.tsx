'use client';

import type {
  CampaignDto,
  CampaignStep,
  ClientFacts,
  KnowledgeFactDto,
  Organisation,
} from '@alias/contracts';
import { ArrowLeft, Building2, Megaphone, MessagesSquare } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import { fetchClientFacts, fetchKnowledgeFacts } from '@/lib/admin-facts-api';
import { fetchOrganisationConversations } from '@/lib/client-chat-api';
import { initialsOf } from '@/lib/initials';
import { fetchOrganisation, fetchOrganisationCampaigns } from '@/lib/organisations-api';
import { ClientFactsTab } from './client-facts-tab';
import { KnowledgeFactsTab } from './knowledge-facts-tab';

type LoadState =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | {
      status: 'ready';
      organisation: Organisation;
      campaigns: CampaignDto[];
      primaryConversationId: string | null;
    };

type ClientFactsLoadState =
  | { status: 'loading'; data: null }
  | { status: 'error'; data: null }
  | { status: 'ready'; data: ClientFacts };

type KnowledgeFactsLoadState = {
  status: 'loading' | 'error' | 'ready';
  items: KnowledgeFactDto[];
};

function stepBadgeVariant(step: CampaignStep): 'success' | 'info' | 'neutral' {
  if (step === 'live') return 'success';
  if (step === 'creatives' || step === 'budget') return 'info';
  return 'neutral';
}

/**
 * Admin Client Profile (`/admin/clients/[id]`): backed by real `/api/v1/organisations/{id}`,
 * campaigns, conversations, Client Facts, and Knowledge Facts endpoints.
 */
export function ClientDetail({ organisationId }: { organisationId: string }) {
  const t = useTranslations('adminClient');
  const campaignT = useTranslations('clientCampaigns');
  const format = useFormatter();

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const [factsState, setFactsState] = useState<ClientFactsLoadState>({
    status: 'loading',
    data: null,
  });
  const [factsAttempt, setFactsAttempt] = useState(0);

  const [knowledgeState, setKnowledgeState] = useState<KnowledgeFactsLoadState>({
    status: 'loading',
    items: [],
  });
  const [knowledgeAttempt, setKnowledgeAttempt] = useState(0);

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
        const [campaigns, conversations] = await Promise.all([
          fetchOrganisationCampaigns(organisation.id),
          fetchOrganisationConversations(organisation.id).catch(() => []),
        ]);
        if (cancelled) return;
        const primary =
          conversations.find((item) => item.channel === 'website') ?? conversations[0] ?? null;
        setState({
          status: 'ready',
          organisation,
          campaigns,
          primaryConversationId: primary?.id ?? null,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [organisationId, attempt]);

  const resolvedOrgId = state.status === 'ready' ? state.organisation.id : null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `factsAttempt` triggers manual retries.
  useEffect(() => {
    if (!resolvedOrgId) {
      setFactsState({ status: 'loading', data: null });
      return;
    }

    let cancelled = false;
    setFactsState({ status: 'loading', data: null });

    fetchClientFacts(resolvedOrgId)
      .then((response) => {
        if (cancelled) return;
        setFactsState({ status: 'ready', data: response.clientFacts });
      })
      .catch(() => {
        if (cancelled) return;
        setFactsState({ status: 'error', data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedOrgId, factsAttempt]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `knowledgeAttempt` triggers manual retries.
  useEffect(() => {
    if (!resolvedOrgId) {
      setKnowledgeState({ status: 'loading', items: [] });
      return;
    }

    let cancelled = false;
    setKnowledgeState({ status: 'loading', items: [] });

    fetchKnowledgeFacts(resolvedOrgId)
      .then((items) => {
        if (cancelled) return;
        setKnowledgeState({ status: 'ready', items });
      })
      .catch(() => {
        if (cancelled) return;
        setKnowledgeState({ status: 'error', items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedOrgId, knowledgeAttempt]);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const retryFacts = useCallback(() => {
    setFactsAttempt((count) => count + 1);
  }, []);

  const retryKnowledge = useCallback(() => {
    setKnowledgeAttempt((count) => count + 1);
  }, []);

  const handleChangeKnowledgeFacts = useCallback(
    (updater: (current: KnowledgeFactDto[]) => KnowledgeFactDto[]) => {
      setKnowledgeState((prev) => ({
        status: prev.status === 'ready' ? 'ready' : 'ready',
        items: updater(prev.items),
      }));
    },
    [],
  );

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'not_found') return <PageNotFound />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={retry} />;
  }

  const { organisation, campaigns, primaryConversationId } = state;
  const latestCampaign = campaigns[0] ?? null;
  const campaignWorkspaceHref = latestCampaign
    ? adminCampaignHref({ organisationId: organisation.id, campaignId: latestCampaign.id })
    : '/admin/campaign';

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
          {primaryConversationId ? (
            <Link
              href={`/admin/inbox?conversation=${primaryConversationId}`}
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

      <Tabs defaultValue="overview" className="flex flex-col gap-6">
        <TabsList aria-label={t('tabsLabel')} className="w-fit max-w-full flex-wrap">
          <TabsTrigger value="overview">{t('tabs.overview')}</TabsTrigger>
          <TabsTrigger value="facts">{t('tabs.facts')}</TabsTrigger>
          <TabsTrigger value="knowledge">{t('tabs.knowledge')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-1">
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
        </TabsContent>

        <TabsContent value="facts" className="pt-1">
          {factsState.status === 'loading' ? (
            <LoadingState />
          ) : factsState.status === 'error' ? (
            <ErrorState message={t('facts.loadError')} onRetry={retryFacts} />
          ) : (
            <ClientFactsTab clientFacts={factsState.data} conversationId={primaryConversationId} />
          )}
        </TabsContent>

        <TabsContent value="knowledge" className="pt-1">
          <KnowledgeFactsTab
            organisationId={organisation.id}
            status={knowledgeState.status}
            facts={knowledgeState.items}
            onRetry={retryKnowledge}
            onChangeFacts={handleChangeKnowledgeFacts}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
