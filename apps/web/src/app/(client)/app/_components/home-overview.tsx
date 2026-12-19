'use client';

import {
  CAMPAIGN_STEPS,
  type CampaignDto,
  type CampaignStep,
  ORGANISATION_NAME_MAX_LENGTH,
} from '@alias/contracts';
import { ArrowRight, Building2, Check, Circle, Megaphone, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
import { PageNotFound } from '@/components/shell/page-not-found';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspaces } from '@/components/workspace-provider';
import { fetchOrganisationCampaigns, OrganisationsApiError } from '@/lib/organisations-api';
import { cn } from '@/lib/utils';

type GreetingPeriod = 'greeting' | 'morning' | 'afternoon' | 'evening';

function getGreetingPeriod(hour: number): GreetingPeriod {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

function stepBadgeVariant(step: CampaignStep): 'success' | 'info' | 'neutral' {
  if (step === 'live') return 'success';
  if (step === 'creatives' || step === 'budget') return 'info';
  return 'neutral';
}

function BlankOnboarding({
  title,
  firstName,
  greetingPeriod,
}: {
  title: string;
  firstName: string | null;
  greetingPeriod: GreetingPeriod;
}) {
  const t = useTranslations('clientHome');
  const { createWorkspace, maxOrganisations } = useWorkspaces();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('onboarding.nameRequired'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createWorkspace(trimmed);
      toast.success(t('onboarding.createdToast', { name: created.name }));
    } catch (err) {
      if (
        err instanceof OrganisationsApiError &&
        (err.status === 409 || err.code === 'ORGANISATION_LIMIT_REACHED')
      ) {
        setError(t('onboarding.limitReached', { max: maxOrganisations }));
      } else {
        setError(t('onboarding.createError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 border-b border-border pb-4">
        <h1 className="sr-only">{title}</h1>
        <p className="text-xl leading-tight font-semibold tracking-tight text-foreground">
          {firstName ? t(`header.${greetingPeriod}`, { name: firstName }) : title}
        </p>
        <p className="text-sm text-muted-foreground">{t('onboarding.subtitle')}</p>
      </header>

      <Card className="mx-auto w-full max-w-lg">
        <CardHeader className="flex flex-col gap-2">
          <span
            aria-hidden="true"
            className="flex size-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary"
          >
            <Building2 className="size-5" />
          </span>
          <CardTitle className="text-lg">
            <h2>{t('onboarding.title')}</h2>
          </CardTitle>
          <CardDescription>{t('onboarding.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={inputId}>{t('onboarding.nameLabel')}</Label>
              <Input
                id={inputId}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (error) setError(null);
                }}
                placeholder={t('onboarding.namePlaceholder')}
                maxLength={ORGANISATION_NAME_MAX_LENGTH}
                autoFocus
                aria-invalid={error ? true : undefined}
              />
              {error ? (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={submitting} className="w-full sm:w-fit">
              {submitting ? t('onboarding.submitting') : t('onboarding.submit')}
              <ArrowRight aria-hidden="true" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Client Home (`/app`): blank workspace onboarding when the signed-in user has no organisations,
 * or the active workspace overview backed by `/api/v1/organisations` and `/api/v1/organisations/{id}/campaigns`.
 */
export function HomeOverview({ title }: { title: string }) {
  const t = useTranslations('clientHome');
  const campaignT = useTranslations('clientCampaigns');
  const format = useFormatter();
  const session = useSession();
  const {
    status,
    organisations,
    selectedOrganisation,
    invalidRequestedOrganisation,
    maxOrganisations,
    retry,
  } = useWorkspaces();

  const [greetingPeriod, setGreetingPeriod] = useState<GreetingPeriod>('greeting');
  const [campaignsState, setCampaignsState] = useState<
    | { status: 'idle' | 'loading'; items: CampaignDto[] }
    | { status: 'ready'; items: CampaignDto[] }
    | { status: 'error'; items: CampaignDto[] }
  >({ status: 'idle', items: [] });
  const [campaignsAttempt, setCampaignsAttempt] = useState(0);

  useEffect(() => {
    setGreetingPeriod(getGreetingPeriod(new Date().getHours()));
  }, []);

  const selectedOrgId = selectedOrganisation?.id ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `campaignsAttempt` triggers manual retry.
  useEffect(() => {
    if (!selectedOrgId) {
      setCampaignsState({ status: 'idle', items: [] });
      return;
    }

    let cancelled = false;
    setCampaignsState((prev) => ({ status: 'loading', items: prev.items }));

    fetchOrganisationCampaigns(selectedOrgId)
      .then((items) => {
        if (cancelled) return;
        setCampaignsState({ status: 'ready', items });
      })
      .catch(() => {
        if (cancelled) return;
        setCampaignsState({ status: 'error', items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [selectedOrgId, campaignsAttempt]);

  const retryCampaigns = useCallback(() => {
    setCampaignsAttempt((count) => count + 1);
  }, []);

  if (status === 'loading') return <LoadingState />;
  if (status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={retry} />;
  }
  if (invalidRequestedOrganisation) {
    return <PageNotFound />;
  }

  const userName = session.status === 'authenticated' ? session.access.user.name : null;
  const firstName = userName?.trim().split(/\s+/)[0] || null;

  if (!selectedOrganisation) {
    return <BlankOnboarding title={title} firstName={firstName} greetingPeriod={greetingPeriod} />;
  }

  const campaigns = campaignsState.items;
  const latestCampaign = campaigns[0] ?? null;
  const liveCount = campaigns.filter((c) => c.step === 'live').length;
  const activeStepIndex = latestCampaign ? CAMPAIGN_STEPS.indexOf(latestCampaign.step) : -1;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-1 border-b border-border pb-4">
        <h1 className="sr-only">{title}</h1>
        <p className="text-xl leading-tight font-semibold tracking-tight text-foreground">
          {firstName ? t(`header.${greetingPeriod}`, { name: firstName }) : title}
        </p>
        <p className="min-w-0 break-words text-sm text-muted-foreground">
          {t('header.activeWorkspace', { name: selectedOrganisation.name })}
        </p>
      </header>

      {/* Next step */}
      <section aria-labelledby="next-step-title" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="next-step-title"
            className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            {t('nextStep')}
          </h2>
          {latestCampaign ? (
            <Badge
              data-testid="current-stage-badge"
              variant={stepBadgeVariant(latestCampaign.step)}
            >
              {campaignT(`table.steps.${latestCampaign.step}`)}
            </Badge>
          ) : null}
        </div>

        <Card className="py-0">
          <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary"
              >
                {latestCampaign ? (
                  <Megaphone className="size-4" />
                ) : (
                  <Sparkles className="size-4" />
                )}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="break-words text-base leading-snug font-semibold text-card-foreground">
                  {latestCampaign
                    ? t('workspace.continueCampaignTitle', { name: latestCampaign.name })
                    : t('workspace.firstCampaignTitle')}
                </h3>
                <p className="max-w-prose text-sm text-muted-foreground">
                  {latestCampaign
                    ? t('workspace.continueCampaignDescription', {
                        step: campaignT(`table.steps.${latestCampaign.step}`),
                      })
                    : t('workspace.firstCampaignDescription')}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2.5 sm:justify-end">
              {latestCampaign ? (
                <Link
                  href={`/app/campaigns/${latestCampaign.id}?org=${selectedOrganisation.id}`}
                  className={buttonVariants({ size: 'md' })}
                >
                  {t('workspace.openCampaign')}
                  <ArrowRight aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  href={`/app/campaigns?org=${selectedOrganisation.id}`}
                  className={buttonVariants({ size: 'md' })}
                >
                  {t('workspace.createCampaign')}
                  <ArrowRight aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </Card>
      </section>

      {/* Workspace KPIs */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="py-0">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t('workspace.kpis.campaigns')}
            </p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              {campaignsState.status === 'loading' ? (
                <Skeleton className="h-7 w-10" />
              ) : (
                campaigns.length
              )}
            </p>
            <p className="truncate text-xs text-muted-foreground">{selectedOrganisation.name}</p>
          </div>
        </Card>

        <Card className="py-0">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t('workspace.kpis.liveCampaigns')}
            </p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              {campaignsState.status === 'loading' ? <Skeleton className="h-7 w-10" /> : liveCount}
            </p>
            <p className="text-xs text-muted-foreground">{t('workspace.kpis.liveHint')}</p>
          </div>
        </Card>

        <Card className="py-0 sm:col-span-2 lg:col-span-1">
          <div className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t('workspace.kpis.workspaces')}
            </p>
            <p className="text-2xl font-semibold tracking-tight text-card-foreground tabular-nums">
              {organisations.length} / {maxOrganisations}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('workspace.kpis.createdOn', {
                date: format.dateTime(new Date(selectedOrganisation.createdAt), {
                  dateStyle: 'medium',
                }),
              })}
            </p>
          </div>
        </Card>
      </div>

      {/* 4-Step Campaign Workflow */}
      <section aria-labelledby="campaign-steps-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="campaign-steps-title" className="text-sm font-semibold text-foreground">
            {t('workspace.stepsTitle')}
          </h2>
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {selectedOrganisation.name}
          </span>
        </div>

        <Card className="py-0">
          <CardContent className="p-4 sm:p-5">
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CAMPAIGN_STEPS.map((step, index) => {
                const isDone = activeStepIndex > index;
                const isCurrent = activeStepIndex === index;

                return (
                  <li
                    key={step}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border p-3',
                      isCurrent ? 'border-primary/40 bg-muted/35' : 'border-border/60',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs',
                        isDone
                          ? 'border-success/40 bg-success/10 text-success'
                          : isCurrent
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-border bg-muted text-muted-foreground',
                      )}
                    >
                      {isDone ? <Check className="size-3.5" /> : <Circle className="size-2.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-card-foreground">
                        {campaignT(`table.steps.${step}`)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isDone
                          ? t('workspace.stepStatus.done')
                          : isCurrent
                            ? t('workspace.stepStatus.current')
                            : t('workspace.stepStatus.upcoming')}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      </section>

      {/* Recent campaigns for this workspace */}
      <section aria-labelledby="workspace-campaigns-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="workspace-campaigns-title" className="text-sm font-semibold text-foreground">
            {t('workspace.campaignsTitle')}
          </h2>
          <Link
            href={`/app/campaigns?org=${selectedOrganisation.id}`}
            className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            {t('overview.viewAll')}
          </Link>
        </div>

        {campaignsState.status === 'error' ? (
          <ErrorState message={t('workspace.campaignsLoadError')} onRetry={retryCampaigns} />
        ) : campaignsState.status === 'loading' ? (
          <Card className="p-4">
            <Skeleton className="h-12 w-full" />
          </Card>
        ) : campaigns.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title={t('workspace.campaignsEmptyTitle')}
            description={t('workspace.campaignsEmptyDescription')}
            action={
              <Link
                href={`/app/campaigns?org=${selectedOrganisation.id}`}
                className={buttonVariants({ size: 'sm' })}
              >
                {t('workspace.createCampaign')}
              </Link>
            }
          />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {campaigns.slice(0, 5).map((campaign) => (
              <li key={campaign.id}>
                <Card className="py-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/app/campaigns/${campaign.id}?org=${selectedOrganisation.id}`}
                        className="block truncate font-medium text-card-foreground underline-offset-4 hover:underline"
                      >
                        {campaign.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {t('workspace.campaignRun', { number: campaign.number })}
                      </p>
                    </div>
                    <Badge variant={stepBadgeVariant(campaign.step)}>
                      {campaignT(`table.steps.${campaign.step}`)}
                    </Badge>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
