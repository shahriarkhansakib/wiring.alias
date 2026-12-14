'use client';

import type { Creative, CreativeSet } from '@alias/contracts';
import { Expand } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { readCurrentRun } from '@/app/(client)/app/_components/current-run';
import { RequestOutputChangesDialog } from '@/app/(client)/app/_components/request-output-changes-dialog';
import { NoRunState, WaitingState } from '@/app/(client)/app/_components/run-states';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { CreativePreview } from '@/components/creative-preview';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  approveCreatives,
  getCreativeSetVersions,
  requestCreativeChanges,
} from '@/lib/data/creatives';
import { getOrganisation } from '@/lib/data/organisations';
import { useDemoQuery } from '@/lib/data/use-demo-query';

type PlacementFilter = 'all' | 'feed' | 'story';

/** The current run, its workspace name, and its visible creative set versions (Q1). */
async function readClientCreatives() {
  const current = await readCurrentRun();
  if (!current) return null;
  const org = await getOrganisation(current.organisationId);
  if (!current.run) {
    return { runId: null, pageName: org?.name, versions: [] as CreativeSet[] };
  }
  return {
    runId: current.run.id,
    pageName: org?.name,
    versions: await getCreativeSetVersions(current.run.id),
  };
}

/**
 * The client's creatives (`/app/creatives`): the waiting state (Q1), then a filterable grid of
 * `CreativePreview`s with click-to-enlarge, **Approve all**, and **Request changes**.
 */
export function ClientCreatives() {
  const t = useTranslations('clientCreatives');
  const router = useRouter();
  const screen = useDemoQuery(readClientCreatives, []);
  const [filter, setFilter] = useState<PlacementFilter>('all');
  const [previewed, setPreviewed] = useState<Creative | null>(null);

  if (screen.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={screen.retry} />;
  }
  if (screen.status === 'loading' || screen.data === null) return <LoadingState />;

  const { runId, pageName, versions } = screen.data;
  if (!runId) return <NoRunState description={t('noRun')} />;

  const latest = versions.at(-1);
  const waiting = !latest || latest.status === 'changes_requested';
  const set = waiting ? null : latest;
  if (!set) return <WaitingState description={t('waiting')} />;

  const filtered =
    filter === 'all'
      ? set.creatives
      : set.creatives.filter((creative) => creative.placement === filter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <ApprovalStatusBadge status={set.status} />
          <p className="text-sm text-muted-foreground">
            {t('countLine', { count: set.creatives.length, version: set.version })}
          </p>
        </div>
        <fieldset className="flex items-center gap-1.5 border-0 p-0">
          <legend className="sr-only">{t('filterLabel')}</legend>
          {(['all', 'feed', 'story'] as const).map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={filter === option ? 'secondary' : 'outline'}
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {t(`filters.${option}`)}
            </Button>
          ))}
        </fieldset>
      </div>

      <ul className="grid items-start gap-4 sm:grid-cols-2" aria-label={t('gridLabel')}>
        {filtered.map((creative) => (
          <li key={creative.id} className="flex flex-col gap-2">
            <CreativePreview creative={creative} pageName={pageName} />
            <div className="flex items-center justify-between gap-2 px-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPreviewed(creative)}
              >
                <Expand aria-hidden="true" className="size-3.5" />
                {t('enlarge')}
              </Button>
              {set.status === 'client_review' ? (
                <RequestOutputChangesDialog
                  openLabel={t('requestOne')}
                  title={t('requestChanges.title')}
                  description={t('requestChanges.description')}
                  fieldLabel={t('requestChanges.label')}
                  placeholder={t('requestChanges.placeholder')}
                  requiredMessage={t('requestChanges.required')}
                  cancelLabel={t('requestChanges.cancel')}
                  sendLabel={t('requestChanges.send')}
                  sentMessage={t('requestChanges.sent')}
                  errorMessage={t('requestChanges.error')}
                  prefix={creative.headline}
                  onSubmit={async (comment) => {
                    await requestCreativeChanges({ runId, comment });
                  }}
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      <div
        className={
          set.status === 'client_review'
            ? 'sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-4 shadow-sm backdrop-blur'
            : 'flex flex-wrap items-center gap-3'
        }
      >
        {set.status === 'client_review' ? (
          <>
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
            <RequestOutputChangesDialog
              openLabel={t('requestChanges.open')}
              title={t('requestChanges.title')}
              description={t('requestChanges.description')}
              fieldLabel={t('requestChanges.label')}
              placeholder={t('requestChanges.placeholder')}
              requiredMessage={t('requestChanges.required')}
              cancelLabel={t('requestChanges.cancel')}
              sendLabel={t('requestChanges.send')}
              sentMessage={t('requestChanges.sent')}
              errorMessage={t('requestChanges.error')}
              onSubmit={async (comment) => {
                await requestCreativeChanges({ runId, comment });
              }}
            />
          </>
        ) : (
          <Link href="/app" className={buttonVariants()}>
            {t('nextStep')}
          </Link>
        )}
      </div>

      <Dialog open={previewed !== null} onOpenChange={(open) => !open && setPreviewed(null)}>
        <DialogContent className="max-w-lg">
          {previewed ? (
            <>
              <DialogHeader>
                <DialogTitle>{previewed.headline}</DialogTitle>
              </DialogHeader>
              <CreativePreview creative={previewed} pageName={pageName} />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
