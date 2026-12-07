'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { readCurrentRun } from '@/app/(client)/app/_components/current-run';
import { NoRunState, WaitingState } from '@/app/(client)/app/_components/run-states';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { CreativePreview } from '@/components/creative-preview';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { buttonVariants } from '@/components/ui/button-variants';
import { approveCreatives, getCreativeSet } from '@/lib/data/creatives';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** The current run and its creative set as the client may see it (Q1). */
async function readClientCreatives() {
  const current = await readCurrentRun();
  if (!current) return null;
  if (!current.run) return { runId: null, set: null };
  return { runId: current.run.id, set: await getCreativeSet(current.run.id) };
}

/**
 * The client's creatives (`/app/creatives`): the waiting state (Q1), then a grid of
 * `CreativePreview`s with **Approve all**; Home then asks to Connect Meta (D9). Per-creative
 * review is Later.
 */
export function ClientCreatives() {
  const t = useTranslations('clientCreatives');
  const router = useRouter();
  const screen = useDemoQuery(readClientCreatives, []);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { runId, set } = screen.data;
  if (!runId) return <NoRunState description={t('noRun')} />;
  if (!set) return <WaitingState description={t('waiting')} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <ApprovalStatusBadge status={set.status} />
        <p className="text-sm text-muted-foreground">
          {t('countLine', { count: set.creatives.length, version: set.version })}
        </p>
      </div>
      <ul className="grid items-start gap-4 sm:grid-cols-2" aria-label={t('gridLabel')}>
        {set.creatives.map((creative) => (
          <li key={creative.id}>
            <CreativePreview creative={creative} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        {set.status === 'client_review' ? (
          <ApproveDialog
            label={t('approve')}
            title={t('approveTitle')}
            description={t('approveDescription', { count: set.creatives.length })}
            confirmLabel={t('approveConfirm')}
            doneMessage={t('approved')}
            errorMessage={t('approveError')}
            onApprove={async () => {
              await approveCreatives({ runId, side: 'client' });
              router.push('/app');
            }}
          />
        ) : (
          <Link href="/app" className={buttonVariants()}>
            {t('nextStep')}
          </Link>
        )}
      </div>
    </div>
  );
}
