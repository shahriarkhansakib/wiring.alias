'use client';

import type { BriefDto, CampaignDto, CampaignStep, Organisation } from '@alias/contracts';
import { Hourglass } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { WaitingState } from '@/app/(client)/app/_components/run-states';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import {
  answeredChangeRequestForVersion,
  approveBrief,
  fetchBriefVersions,
  latestBriefVersion,
  orderBriefVersionsNewestFirst,
  requestBriefChanges,
} from '@/lib/briefs-api';
import { BriefFields, EarlierBriefVersion } from './brief-version';
import { RequestChangesDialog } from './request-changes-dialog';

type ClientBriefLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; versions: BriefDto[] };

/**
 * Brief step inside the real API-backed `/app/campaigns/[id]` 4-step workspace:
 * respects backend Q1 visibility (`staff_review` versions never appear), renders the latest
 * visible brief + D6 client approval / change-request workflow, and shows immutable earlier
 * versions newest first.
 */
export function ClientCampaignBriefStep({
  organisation,
  campaign,
  onApproved,
  onSelectStep,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
  onApproved: () => Promise<void> | void;
  onSelectStep: (step: CampaignStep) => void;
}) {
  const t = useTranslations('clientBrief');
  const workspaceT = useTranslations('clientCampaignWorkspace');
  const runT = useTranslations('clientRun');
  const [state, setState] = useState<ClientBriefLoadState>({ status: 'loading' });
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

  if (state.status === 'loading') {
    return <LoadingState />;
  }

  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={() => void loadVersions(false)} />;
  }

  const { versions } = state;
  const latest = latestBriefVersion(versions);
  // A version in `changes_requested` is closed; the new immutable version is with staff (Q1, D6).
  const waiting = !latest || latest.status === 'changes_requested';
  const current = waiting ? null : latest;
  const earlier = waiting
    ? orderBriefVersionsNewestFirst(versions)
    : orderBriefVersionsNewestFirst(versions).slice(1);
  const answeredComment = current ? answeredChangeRequestForVersion(versions, current) : null;

  return (
    <div className="flex flex-col gap-6">
      {current ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <ApprovalStatusBadge status={current.status} />
            <p className="text-sm text-muted-foreground">
              {earlier.reduce(
                (line, brief) =>
                  t('versionLineMore', {
                    line,
                    version: brief.version,
                    status: brief.status,
                  }),
                t('versionLine', { version: current.version }),
              )}
            </p>
          </div>
          {answeredComment ? (
            <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
              <p className="font-medium text-foreground">{t('updatedFromNote')}</p>
              <p className="text-muted-foreground">{answeredComment}</p>
            </div>
          ) : null}
          <Card>
            <CardContent>
              <BriefFields brief={current} />
            </CardContent>
          </Card>
          <div className="flex flex-wrap items-center gap-3">
            {current.status === 'client_review' ? (
              <>
                <ApproveDialog
                  label={t('approve')}
                  title={t('approveTitle')}
                  description={t('approveDescription', { version: current.version })}
                  confirmLabel={t('approveConfirm')}
                  doneMessage={t('approved')}
                  errorMessage={t('approveError')}
                  onApprove={async () => {
                    await approveBrief(organisation.id, current.id);
                    await loadVersions(true);
                    await onApproved();
                  }}
                />
                <RequestChangesDialog
                  onSubmit={async (comment) => {
                    await requestBriefChanges(organisation.id, current.id, { comment });
                    await loadVersions(true);
                  }}
                />
              </>
            ) : (
              <Button type="button" onClick={() => onSelectStep('budget')}>
                {t('nextStep')}
              </Button>
            )}
          </div>
        </>
      ) : versions.length === 0 ? (
        <EmptyState
          icon={Hourglass}
          title={workspaceT('emptySteps.brief.title')}
          description={t('waiting')}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/app" className={buttonVariants({ variant: 'outline' })}>
                {runT('backHome')}
              </Link>
              <Link href="/app/chat" className={buttonVariants({ variant: 'outline' })}>
                {runT('askInChat')}
              </Link>
            </div>
          }
        />
      ) : (
        <WaitingState description={t('waiting')} />
      )}

      {earlier.length > 0 ? (
        <section aria-labelledby="earlier-versions" className="flex flex-col gap-3">
          <h2 id="earlier-versions" className="text-sm font-medium text-muted-foreground">
            {t('earlierVersions')}
          </h2>
          {earlier.map((brief) => (
            <EarlierBriefVersion key={brief.id} brief={brief} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
