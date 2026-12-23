'use client';

import type { Brief } from '@alias/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { readCurrentRun } from '@/app/(client)/app/_components/current-run';
import { NoRunState, WaitingState } from '@/app/(client)/app/_components/run-states';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import { approveBrief, getBriefVersions, requestBriefChanges } from '@/lib/data/briefs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { BriefFields, EarlierBriefVersion } from './brief-version';
import { RequestChangesDialog } from './request-changes-dialog';

/** The current run and every brief version the client may see (Q1: staff-approved only). */
async function readClientBrief() {
  const current = await readCurrentRun();
  if (!current) return null;
  if (!current.run) return { runId: null, versions: [] as Brief[] };
  return { runId: current.run.id, versions: await getBriefVersions(current.run.id) };
}

/**
 * The client's brief (`/app/brief`, D3: the current run's). While staff prepare a version, the
 * waiting state (Q1) with any earlier version readable below it. In `client_review`: **Approve**
 * (primary; then Home) and **Request changes** (secondary, D6). Once approved, read-only, with a
 * link to the next step (D5).
 */
export function ClientBrief() {
  const t = useTranslations('clientBrief');
  const router = useRouter();
  const screen = useDemoQuery(readClientBrief, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { runId, versions } = screen.data;
  if (!runId) return <NoRunState description={t('noRun')} />;

  const latest = versions.at(-1);
  // A version in `changes_requested` is closed: the next one is with staff (D6, D8).
  const waiting = !latest || latest.status === 'changes_requested';
  const current = waiting ? null : latest;
  // Newest first.
  const earlier = (waiting ? versions : versions.slice(0, -1)).slice().reverse();
  const answeredComment =
    current && current.version > 1
      ? (earlier[0]?.approvals.findLast((record) => record.decision === 'changes_requested')
          ?.comment ?? null)
      : null;

  return (
    <div className="flex flex-col gap-6">
      {current ? (
        <CurrentBrief
          brief={current}
          answeredComment={answeredComment}
          answeredLabel={t('updatedFromNote')}
          versionLine={earlier.reduce(
            (line, brief) =>
              t('versionLineMore', {
                line,
                version: brief.version,
                status: brief.status,
              }),
            t('versionLine', { version: current.version }),
          )}
          actions={
            current.status === 'client_review' ? (
              <>
                <ApproveDialog
                  label={t('approve')}
                  title={t('approveTitle')}
                  description={t('approveDescription', { version: current.version })}
                  confirmLabel={t('approveConfirm')}
                  doneMessage={t('approved')}
                  errorMessage={t('approveError')}
                  onApprove={async () => {
                    await approveBrief({ runId, side: 'client' });
                    router.push('/app');
                  }}
                />
                <RequestChangesDialog
                  onSubmit={async (comment) => {
                    await requestBriefChanges({ runId, comment });
                  }}
                />
              </>
            ) : (
              <Link href="/app" className={buttonVariants()}>
                {t('nextStep')}
              </Link>
            )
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

/** The version the client is deciding on (or has approved): status, version line, fields. */
function CurrentBrief({
  brief,
  versionLine,
  answeredComment,
  answeredLabel,
  actions,
}: {
  brief: Brief;
  versionLine: string;
  answeredComment: string | null;
  answeredLabel: string;
  actions: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <ApprovalStatusBadge status={brief.status} />
        <p className="text-sm text-muted-foreground">{versionLine}</p>
      </div>
      {answeredComment ? (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          <p className="font-medium text-foreground">{answeredLabel}</p>
          <p className="text-muted-foreground">{answeredComment}</p>
        </div>
      ) : null}
      <Card>
        <CardContent>
          <BriefFields brief={brief} />
        </CardContent>
      </Card>
      <div
        className={
          brief.status === 'client_review'
            ? 'sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-4 shadow-sm backdrop-blur'
            : 'flex flex-wrap items-center gap-3'
        }
      >
        {actions}
      </div>
    </>
  );
}
