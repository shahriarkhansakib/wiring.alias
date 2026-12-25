'use client';

import type { BriefDto, CampaignDto, Organisation } from '@alias/contracts';
import { AlertCircle, FileText } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { BriefVersionHistory } from '@/app/(admin)/admin/briefs/[id]/_components/brief-version-history';
import { AdminBriefFields } from '@/app/(admin)/admin/briefs/[id]/_components/staff-brief-review';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  answeredChangeRequestForVersion,
  approveBrief,
  BriefsApiError,
  fetchBriefVersions,
  generateCampaignBrief,
  isBriefInternallyApproved,
  latestBriefVersion,
  missingRequiredBriefFactsFromError,
} from '@/lib/briefs-api';
import { fetchOrganisationConversations } from '@/lib/client-chat-api';

type BriefLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; versions: BriefDto[] };

/**
 * Brief step inside the real API-backed `/admin/campaign` 4-step workspace:
 * loads campaign brief versions, generates v1 deterministically from facts, runs D6 staff
 * internal approval & send-to-client actions, and renders immutable brief version history.
 */
export function AdminCampaignBriefStep({
  organisation,
  campaign,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
}) {
  const t = useTranslations('adminCampaignWorkspace');
  const briefT = useTranslations('adminBrief');

  const [state, setState] = useState<BriefLoadState>({ status: 'loading' });
  const [generating, setGenerating] = useState(false);
  const [missingFacts, setMissingFacts] = useState<string[]>([]);
  // `null` when the client has no conversation yet: the inbox then has nowhere to edit facts.
  const [editFactsHref, setEditFactsHref] = useState<string | null>('/admin/inbox');
  const generatingRef = useRef(false);
  const reqRef = useRef(0);

  const loadVersions = useCallback(
    async (silent = false) => {
      const reqId = ++reqRef.current;
      if (!silent) {
        setState({ status: 'loading' });
      }
      try {
        const res = await fetchBriefVersions(organisation.id, campaign.id);
        if (reqId !== reqRef.current) return;
        setState({ status: 'ready', versions: res.items });
      } catch {
        if (reqId !== reqRef.current) return;
        setState({ status: 'error' });
      }
    },
    [organisation.id, campaign.id],
  );

  useEffect(() => {
    void loadVersions(false);
    return () => {
      reqRef.current += 1;
    };
  }, [loadVersions]);

  async function handleGenerate() {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setGenerating(true);
    try {
      const created = await generateCampaignBrief(organisation.id, campaign.id);
      setMissingFacts([]);
      toast.success(t('workspace.brief.generated', { version: created.version }));
      await loadVersions(true);
    } catch (error) {
      if (error instanceof BriefsApiError && error.status === 409) {
        const missing = missingRequiredBriefFactsFromError(error);
        if (missing.length > 0) {
          setMissingFacts(missing);
          try {
            const conversations = await fetchOrganisationConversations(organisation.id);
            const firstConversation = conversations[0];
            setEditFactsHref(
              firstConversation ? `/admin/inbox?conversation=${firstConversation.id}` : null,
            );
          } catch {
            setEditFactsHref('/admin/inbox');
          }
          toast.error(t('workspace.brief.missingFactsToast'));
        } else {
          toast.error(t('workspace.brief.generateConflict'));
          await loadVersions(true);
        }
      } else {
        toast.error(t('workspace.brief.generateError'));
      }
    } finally {
      generatingRef.current = false;
      setGenerating(false);
    }
  }

  if (state.status === 'loading') {
    return <LoadingState />;
  }

  if (state.status === 'error') {
    return <ErrorState message={briefT('loadError')} onRetry={() => void loadVersions(false)} />;
  }

  const { versions } = state;
  const latest = latestBriefVersion(versions);

  const missingFactLabelMap: Record<string, string> = {
    offer: t('workspace.brief.missingFactLabels.offer'),
    goal: t('workspace.brief.missingFactLabels.goal'),
    areas: t('workspace.brief.missingFactLabels.areas'),
    budget: t('workspace.brief.missingFactLabels.budget'),
    duration: t('workspace.brief.missingFactLabels.duration'),
  };

  if (!latest) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState
          icon={FileText}
          title={t('noBriefTitle')}
          description={
            campaign.step === 'brief'
              ? t('workspace.brief.emptyReadyDescription')
              : t('workspace.emptySteps.brief.description')
          }
          action={
            campaign.step === 'brief' ? (
              <Button type="button" loading={generating} onClick={() => void handleGenerate()}>
                {generating ? t('workspace.brief.generating') : t('workspace.brief.generate')}
              </Button>
            ) : undefined
          }
        />
        {missingFacts.length > 0 ? (
          <Card className="border-destructive/40 bg-destructive/5" role="alert">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertCircle aria-hidden="true" className="size-4 text-destructive" />
                <span>{t('workspace.brief.missingFactsTitle')}</span>
              </CardTitle>
              <CardDescription>{t('workspace.brief.missingFactsDescription')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <ul className="list-disc pl-5 text-sm text-foreground">
                {missingFacts.map((fact) => (
                  <li key={fact}>{missingFactLabelMap[fact] ?? fact}</li>
                ))}
              </ul>
              {editFactsHref ? (
                <div>
                  <Link
                    href={editFactsHref}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {t('workspace.brief.editFactsLink')}
                  </Link>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t('workspace.brief.noConversation')}
                </p>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    );
  }

  const answeredComment = answeredChangeRequestForVersion(versions, latest);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle>
                <h2>{t('briefHeading', { version: latest.version })}</h2>
              </CardTitle>
              <ApprovalStatusBadge status={latest.status} />
            </div>
            <Link
              href={`/admin/briefs/${latest.id}?organisation=${organisation.id}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('openFullBrief')}
            </Link>
          </div>
          <CardDescription>{organisation.name}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {answeredComment ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-sm">
              <p className="font-medium text-foreground">
                {briefT('changeRequestTitle', { version: latest.version - 1 })}
              </p>
              <blockquote className="mt-1 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground">
                {answeredComment}
              </blockquote>
            </div>
          ) : null}

          <AdminBriefFields brief={latest} />

          {latest.status === 'staff_review' ? (
            <StaffReviewActions
              internallyApproved={isBriefInternallyApproved(latest)}
              sendTitle={briefT('approveTitle')}
              sendDescription={briefT('approveDescription', {
                client: organisation.name,
                version: latest.version,
              })}
              sentMessage={briefT('approved')}
              sendErrorMessage={briefT('approveError')}
              onInternalApprove={async () => {
                await approveBrief(organisation.id, latest.id, { internalOnly: true });
                await loadVersions(true);
              }}
              onSendToClient={async () => {
                await approveBrief(organisation.id, latest.id);
                await loadVersions(true);
              }}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {latest.status === 'client_review'
                ? briefT('waitingClient')
                : latest.status === 'approved'
                  ? briefT('approvedByClient')
                  : briefT('closed')}
            </p>
          )}
        </CardContent>
      </Card>

      <BriefVersionHistory organisationId={organisation.id} versions={versions} />
    </div>
  );
}
