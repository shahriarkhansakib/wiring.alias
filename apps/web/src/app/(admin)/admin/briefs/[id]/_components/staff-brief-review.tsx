'use client';

import type { BriefDto } from '@alias/contracts';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { PageNotFound } from '@/components/shell/page-not-found';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminCampaignHref } from '@/lib/admin-campaigns-api';
import {
  type AdminBriefReviewContext,
  answeredChangeRequestForVersion,
  approveBrief,
  fetchBriefReviewContext,
  isBriefInternallyApproved,
  latestBriefVersion,
} from '@/lib/briefs-api';
import { cn } from '@/lib/utils';
import { BriefVersionHistory } from './brief-version-history';

type ReviewState =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'ready'; data: AdminBriefReviewContext };

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Displays all immutable brief fields and review timestamps for a single version. */
export function AdminBriefFields({ brief }: { brief: BriefDto }) {
  const t = useTranslations('adminBrief');
  const format = useFormatter();

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Field label={t('fields.businessName')}>{brief.businessName}</Field>
      <Field label={t('fields.tone')}>{brief.tone}</Field>
      <Field label={t('fields.offer')}>{brief.offer}</Field>
      <Field label={t('fields.goal')}>{brief.goal}</Field>
      <Field label={t('fields.areas')}>{brief.audience.areas.join(', ')}</Field>
      <Field label={t('fields.ageRange')}>{t('fields.ageValue', brief.audience.ageRange)}</Field>
      <Field label={t('fields.interests')}>
        {brief.audience.interests.length > 0
          ? brief.audience.interests.join(', ')
          : t('fields.noInterests')}
      </Field>
      <Field label={t('fields.budget')}>
        <Money amount={brief.budget} />
      </Field>
      <Field label={t('fields.duration')}>
        {t('fields.durationValue', { days: brief.durationDays })}
      </Field>
      <Field label={t('fields.keyMessage')} className="sm:col-span-2">
        {brief.keyMessage}
      </Field>
      {brief.staffApprovedAt || brief.clientDecidedAt ? (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground sm:col-span-2">
          {brief.staffApprovedAt ? (
            <span className="tabular-nums">
              {t('metadata.staffApproved', {
                date: format.dateTime(new Date(brief.staffApprovedAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </span>
          ) : null}
          {brief.clientDecidedAt ? (
            <span className="tabular-nums">
              {t('metadata.clientDecided', {
                date: format.dateTime(new Date(brief.clientDecidedAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </span>
          ) : null}
        </div>
      ) : null}
    </dl>
  );
}

/**
 * Staff Brief Review (`/admin/briefs/[id]`) wired to the real Briefs API:
 * shows immutable brief content, answered client change requests, D6 internal sign-off and
 * send-to-client actions on the latest `staff_review` version only, and version history.
 */
export function StaffBriefReview({
  briefId,
  organisationId,
}: {
  briefId: string;
  organisationId?: string | null;
}) {
  const t = useTranslations('adminBrief');
  const [state, setState] = useState<ReviewState>({ status: 'loading' });
  const reqRef = useRef(0);

  const loadReview = useCallback(
    async (silent = false) => {
      const reqId = ++reqRef.current;
      if (!silent) {
        setState({ status: 'loading' });
      }
      try {
        const data = await fetchBriefReviewContext({ organisationId, briefId });
        if (reqId !== reqRef.current) return;
        if (!data) {
          setState({ status: 'not_found' });
          return;
        }
        setState({ status: 'ready', data });
      } catch {
        if (reqId !== reqRef.current) return;
        setState({ status: 'error' });
      }
    },
    [organisationId, briefId],
  );

  useEffect(() => {
    void loadReview(false);
    return () => {
      reqRef.current += 1;
    };
  }, [loadReview]);

  if (state.status === 'not_found') {
    return <PageNotFound />;
  }

  if (state.status === 'loading') {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <LoadingState />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <ErrorState message={t('loadError')} onRetry={() => void loadReview()} />
      </div>
    );
  }

  const { organisation, brief, versions, campaign, primaryConversationId } = state.data;
  const latest = latestBriefVersion(versions);
  const isLatest = latest?.id === brief.id;
  const clientName = organisation.name || brief.businessName;
  const answeredComment = answeredChangeRequestForVersion(versions, brief);

  let decision: ReactNode = null;
  if (!isLatest && latest) {
    decision = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">
          {t('olderVersion', { version: latest.version })}
        </p>
        <Link
          href={`/admin/briefs/${latest.id}?organisation=${organisation.id}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('openCurrent')}
        </Link>
      </div>
    );
  } else if (brief.status === 'staff_review') {
    decision = (
      <StaffReviewActions
        internallyApproved={isBriefInternallyApproved(brief)}
        sendTitle={t('approveTitle')}
        sendDescription={t('approveDescription', { client: clientName, version: brief.version })}
        sentMessage={t('approved')}
        sendErrorMessage={t('approveError')}
        onInternalApprove={async () => {
          await approveBrief(organisation.id, brief.id, { internalOnly: true });
          await loadReview(true);
        }}
        onSendToClient={async () => {
          await approveBrief(organisation.id, brief.id);
          await loadReview(true);
        }}
      />
    );
  } else if (brief.status === 'client_review') {
    decision = <p className="text-sm text-muted-foreground">{t('waitingClient')}</p>;
  } else if (brief.status === 'approved') {
    decision = <p className="text-sm text-muted-foreground">{t('approvedByClient')}</p>;
  } else if (brief.status === 'changes_requested') {
    decision = <p className="text-sm text-muted-foreground">{t('closed')}</p>;
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        {campaign ? (
          <Link
            href={adminCampaignHref({
              organisationId: organisation.id,
              campaignId: campaign.id,
              step: 'brief',
            })}
            className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>{t('backToCampaign')}</span>
          </Link>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-medium text-foreground">{clientName}</p>
          {campaign ? <span className="text-sm text-muted-foreground">{campaign.name}</span> : null}
          <ApprovalStatusBadge status={brief.status} />
          <p className="text-sm text-muted-foreground">
            {t('versionLine', { version: brief.version, count: versions.length })}
          </p>
        </div>
      </div>

      {answeredComment ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t('changeRequestTitle', { version: brief.version - 1 })}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">
              {t('changeRequestBy', { client: clientName })}
            </p>
            <blockquote className="border-l-2 pl-3 whitespace-pre-wrap">
              {answeredComment}
            </blockquote>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent>
          <AdminBriefFields brief={brief} />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        {decision}
        {primaryConversationId ? (
          <Link
            href={`/admin/inbox?conversation=${primaryConversationId}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('openConversation')}
          </Link>
        ) : null}
      </div>

      <BriefVersionHistory
        organisationId={organisation.id}
        versions={versions}
        selectedBriefId={brief.id}
      />
    </div>
  );
}
