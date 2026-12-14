'use client';

import { type CreativeSet, formatBdt } from '@alias/contracts';
import { Images } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { CreativePreview } from '@/components/creative-preview';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isStaffInternallyApproved } from '@/lib/data/approval';
import {
  approveCreatives,
  generateCreatives,
  internalApproveCreatives,
  listStudioQueue,
  type StudioItem,
} from '@/lib/data/creatives';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';
import { EditCreativeDialog } from './edit-creative-dialog';
import { RegenerateCreativeDialog } from './regenerate-creative-dialog';
import {
  STUDIO_STAGE_ORDER,
  type StudioStageId,
  StudioStagePanel,
  StudioStages,
} from './studio-stages';

/**
 * Where a queue item is: no creatives yet, a set for staff to review, or with the client. A queue
 * item's set is only ever `staff_review` or `client_review` (generated sets start in staff review,
 * and the run leaves the queue once the client approves).
 */
function itemStateKey(creativeSet: CreativeSet | null) {
  if (!creativeSet) return 'needsCreatives' as const;
  return creativeSet.status === 'staff_review' ? ('toReview' as const) : ('withClient' as const);
}

/** The set's version, status and its creatives as they will appear on Meta (Feed and Story). */
function CreativeGrid({ runId, creativeSet }: { runId: string; creativeSet: CreativeSet }) {
  const t = useTranslations('adminStudio');
  const canEdit = creativeSet.status === 'staff_review';
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-medium">{t('setTitle', { version: creativeSet.version })}</h3>
        <ApprovalStatusBadge status={creativeSet.status} />
      </div>
      <ul
        aria-label={t('creativesLabel', { version: creativeSet.version })}
        className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {creativeSet.creatives.map((creative) => (
          <li key={creative.id} className="flex flex-col gap-2">
            <CreativePreview creative={creative} />
            {canEdit ? (
              <div className="grid grid-cols-2 gap-2">
                <EditCreativeDialog runId={runId} creative={creative} />
                <RegenerateCreativeDialog runId={runId} creative={creative} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The creative studio: the approved plans waiting for creatives, and for the selected one **one**
 * primary action per state: **Generate creatives** (the shared delay, "Generating…"), then
 * **Approve → send to client**, then nothing while the client decides.
 */
export function CreativeStudio({ selectedRunId }: { selectedRunId: string | null }) {
  const t = useTranslations('adminStudio');
  const queue = useDemoQuery(listStudioQueue, []);
  const [generatingRunId, setGeneratingRunId] = useState<string | null>(null);
  const [stageByRun, setStageByRun] = useState<
    Record<
      string,
      {
        active: StudioStageId;
        completed: StudioStageId[];
        skipped: StudioStageId[];
      }
    >
  >({});

  if (queue.status === 'loading') return <LoadingState />;
  if (queue.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={queue.retry} />;
  if (queue.data.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <p className="text-muted-foreground">{t('intro')}</p>
        <StudioStages
          activeStage="brief"
          completedStages={new Set()}
          skippedStages={new Set()}
          hasCreativeSet={false}
          disabled
          onSelectStage={() => {}}
        />
        <EmptyState icon={Images} title={t('emptyTitle')} description={t('emptyDescription')} />
      </div>
    );
  }

  const items = queue.data;
  const selected: StudioItem | undefined =
    items.find((item) => item.run.id === selectedRunId) ?? items[0];
  if (!selected) return null;
  const isGenerating = generatingRunId === selected.run.id;
  const hasCreativeSet = Boolean(selected.creativeSet);
  const runStageState = stageByRun[selected.run.id] ?? {
    active: hasCreativeSet ? 'final_ad' : 'background',
    completed: hasCreativeSet
      ? ['brief', 'strategy', 'background', 'product', 'composite']
      : ['brief', 'strategy'],
    skipped: [],
  };
  const activeStage: StudioStageId = runStageState.active;
  const completedStages = new Set<StudioStageId>(runStageState.completed);
  const skippedStages = new Set<StudioStageId>(runStageState.skipped);

  function selectStage(stage: StudioStageId) {
    if (!selected) return;
    setStageByRun((prev) => ({
      ...prev,
      [selected.run.id]: { ...runStageState, active: stage },
    }));
  }

  function advanceFromStage(from: StudioStageId, nextStage: StudioStageId) {
    if (!selected) return;
    const completed = new Set<StudioStageId>(runStageState.completed);
    completed.add(from);
    setStageByRun((prev) => ({
      ...prev,
      [selected.run.id]: {
        active: nextStage,
        completed: [...completed],
        skipped: runStageState.skipped.filter((stage) => stage !== from),
      },
    }));
  }

  function skipToFinalAd() {
    if (!selected) return;
    const completed = new Set<StudioStageId>(runStageState.completed);
    const skipped = new Set<StudioStageId>(runStageState.skipped);
    for (const stage of STUDIO_STAGE_ORDER) {
      if (stage !== 'final_ad' && !completed.has(stage)) {
        skipped.add(stage);
      }
    }
    setStageByRun((prev) => ({
      ...prev,
      [selected.run.id]: {
        active: 'final_ad',
        completed: [...completed],
        skipped: [...skipped],
      },
    }));
  }

  async function generate(runId: string) {
    setGeneratingRunId(runId);
    try {
      await generateCreatives({ runId });
      // Always v1: a run is generated once (regenerating is Later in the map).
      toast.success(t('generated', { version: 1 }));
    } catch {
      toast.error(t('generateError'));
    } finally {
      setGeneratingRunId(null);
    }
  }

  let body: ReactNode;
  if (activeStage !== 'final_ad') {
    body = (
      <StudioStagePanel
        stage={activeStage}
        planVersion={selected.plan.version}
        planDays={selected.plan.durationDays}
        planTotal={selected.plan.total}
        hasCreativeSet={hasCreativeSet}
        onContinue={(nextStage) => advanceFromStage(activeStage, nextStage)}
        onSkipToFinalAd={skipToFinalAd}
      />
    );
  } else if (!selected.creativeSet) {
    body = (
      <div className="flex flex-col items-start gap-4">
        <p className="text-sm text-muted-foreground">{t('generateDescription')}</p>
        <Button loading={isGenerating} onClick={() => generate(selected.run.id)}>
          {isGenerating ? t('generating') : t('generate')}
        </Button>
        {isGenerating ? <LoadingState label={t('generating')} /> : null}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-6">
        <CreativeGrid runId={selected.run.id} creativeSet={selected.creativeSet} />
        {selected.creativeSet.status === 'staff_review' ? (
          <StaffReviewActions
            internallyApproved={isStaffInternallyApproved(selected.creativeSet)}
            sendTitle={t('approveTitle')}
            sendDescription={t('approveDescription', {
              client: selected.organisation.name,
              version: selected.creativeSet.version,
            })}
            sentMessage={t('approved')}
            sendErrorMessage={t('approveError')}
            onInternalApprove={() => internalApproveCreatives({ runId: selected.run.id })}
            onSendToClient={() => approveCreatives({ runId: selected.run.id, side: 'staff' })}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t('waitingClient')}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground">{t('intro')}</p>
      <div className="grid gap-6 lg:grid-cols-4">
        <nav aria-label={t('queueLabel')} className="lg:col-span-1">
          <ul className="flex flex-col gap-2">
            {items.map((item) => {
              const isSelected = item.run.id === selected.run.id;
              return (
                <li key={item.run.id}>
                  <Link
                    href={`/admin/studio?run=${item.run.id}`}
                    scroll={false}
                    aria-current={isSelected ? 'true' : undefined}
                    className={cn(
                      'flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-muted',
                      isSelected && 'border-primary bg-muted font-medium',
                    )}
                  >
                    <span>{item.organisation.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('itemLine', {
                        number: item.run.number,
                        state: t(`item.${itemStateKey(item.creativeSet)}`),
                      })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>
              <h2>{selected.organisation.name}</h2>
            </CardTitle>
            <CardDescription>
              {t('planSummary', {
                version: selected.plan.version,
                days: selected.plan.durationDays,
                budget: formatBdt(selected.plan.total),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <StudioStages
              activeStage={activeStage}
              completedStages={completedStages}
              skippedStages={skippedStages}
              hasCreativeSet={hasCreativeSet}
              onSelectStage={selectStage}
            />
            {body}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
