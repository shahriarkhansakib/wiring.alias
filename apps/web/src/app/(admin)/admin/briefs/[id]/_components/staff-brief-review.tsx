'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Money } from '@/components/money';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { isStaffInternallyApproved } from '@/lib/data/approval';
import {
  approveBrief,
  getAnsweredChangeRequest,
  getBriefById,
  getBriefVersions,
  internalApproveBrief,
} from '@/lib/data/briefs';
import { getOrganisationConversation } from '@/lib/data/conversations';
import { getOrganisation } from '@/lib/data/organisations';
import { getRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

/** The brief, its versions, the change request it answers, its client and conversation. */
async function readBriefReview(briefId: string) {
  const brief = await getBriefById(briefId);
  // `RecordAccess` already showed "not found" for a missing brief; this is only the moment after
  // a reset removed it.
  if (!brief) return null;
  const run = await getRun(brief.runId);
  if (!run) return null;
  const [versions, changeRequest, organisation, conversation] = await Promise.all([
    getBriefVersions(run.id),
    getAnsweredChangeRequest(brief.id),
    getOrganisation(run.organisationId),
    getOrganisationConversation(run.organisationId),
  ]);
  return { brief, run, versions, changeRequest, organisation, conversation };
}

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

/**
 * The brief as staff review it: its fields, version and status, and the client's comment when
 * this version answers a change request (D6). **Approve → send to client** while the version is
 * in `staff_review` (v1, and v2 after the client's change request); older versions are read-only.
 */
export function StaffBriefReview({ briefId }: { briefId: string }) {
  const t = useTranslations('adminBrief');
  const review = useDemoQuery(() => readBriefReview(briefId), [briefId]);

  if (review.status === 'loading' || review.data === null) return <LoadingState />;
  if (review.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={review.retry} />;

  const { brief, run, versions, changeRequest, organisation, conversation } = review.data;
  const latest = versions.at(-1);
  const isLatest = latest?.id === brief.id;
  const clientName = organisation?.name ?? brief.businessName;

  let decision: ReactNode = null;
  if (!isLatest && latest) {
    decision = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">
          {t('olderVersion', { version: latest.version })}
        </p>
        <Link
          href={`/admin/briefs/${latest.id}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('openCurrent')}
        </Link>
      </div>
    );
  } else if (brief.status === 'staff_review') {
    decision = (
      <StaffReviewActions
        internallyApproved={isStaffInternallyApproved(brief)}
        sendTitle={t('approveTitle')}
        sendDescription={t('approveDescription', { client: clientName, version: brief.version })}
        sentMessage={t('approved')}
        sendErrorMessage={t('approveError')}
        onInternalApprove={() => internalApproveBrief({ runId: run.id })}
        onSendToClient={() => approveBrief({ runId: run.id, side: 'staff' })}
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
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-medium">{clientName}</p>
        <ApprovalStatusBadge status={brief.status} />
        <p className="text-sm text-muted-foreground">
          {t('versionLine', { version: brief.version, count: versions.length })}
        </p>
      </div>

      {changeRequest ? (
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
              {changeRequest.comment}
            </blockquote>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.offer')}>{brief.offer}</Field>
            <Field label={t('fields.goal')}>{brief.goal}</Field>
            <Field label={t('fields.areas')}>{brief.audience.areas.join(', ')}</Field>
            <Field label={t('fields.ageRange')}>
              {t('fields.ageValue', brief.audience.ageRange)}
            </Field>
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
            <Field label={t('fields.tone')}>{brief.tone}</Field>
            <Field label={t('fields.keyMessage')} className="sm:col-span-2">
              {brief.keyMessage}
            </Field>
          </dl>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        {decision}
        {conversation ? (
          <Link
            href={`/admin/inbox?conversation=${conversation.id}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('openConversation')}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
