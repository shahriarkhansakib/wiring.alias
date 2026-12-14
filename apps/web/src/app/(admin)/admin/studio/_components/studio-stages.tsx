'use client';

import { formatBdt } from '@alias/contracts';
import { ArrowRight, SkipForward } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const STUDIO_STAGE_ORDER = [
  'brief',
  'strategy',
  'background',
  'product',
  'composite',
  'final_ad',
] as const;

export type StudioStageId = (typeof STUDIO_STAGE_ORDER)[number];

type StageStatus = 'done' | 'current' | 'skipped' | 'pending';

const STATUS_BADGE_VARIANT = {
  done: 'success',
  current: 'warning',
  skipped: 'neutral',
  pending: 'neutral',
} as const satisfies Record<StageStatus, 'success' | 'warning' | 'neutral'>;

function statusOfStage({
  stage,
  activeStage,
  completedStages,
  skippedStages,
  hasCreativeSet,
}: {
  stage: StudioStageId;
  activeStage: StudioStageId;
  completedStages: ReadonlySet<StudioStageId>;
  skippedStages: ReadonlySet<StudioStageId>;
  hasCreativeSet: boolean;
}): StageStatus {
  if (hasCreativeSet && stage !== 'final_ad') return 'done';
  if (stage === activeStage) return 'current';
  if (completedStages.has(stage)) return 'done';
  if (skippedStages.has(stage)) return 'skipped';
  return 'pending';
}

type StudioStagesProps = {
  activeStage: StudioStageId;
  completedStages: ReadonlySet<StudioStageId>;
  skippedStages: ReadonlySet<StudioStageId>;
  hasCreativeSet: boolean;
  disabled?: boolean;
  onSelectStage: (stage: StudioStageId) => void;
};

/**
 * Six-stage creative pipeline cards styled in Alias's calm neutral card grid, matching the
 * `/admin` dashboard cards: 1px border, rounded surface, status badge, and keyboard focus state.
 */
export function StudioStages({
  activeStage,
  completedStages,
  skippedStages,
  hasCreativeSet,
  disabled = false,
  onSelectStage,
}: StudioStagesProps) {
  const t = useTranslations('adminStudio.stages');

  return (
    <fieldset aria-label={t('navLabel')} className="m-0 border-0 p-0">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {STUDIO_STAGE_ORDER.map((stage) => {
          const isSelected = stage === activeStage;
          const status = statusOfStage({
            stage,
            activeStage,
            completedStages,
            skippedStages,
            hasCreativeSet,
          });
          return (
            <li key={stage}>
              <button
                type="button"
                disabled={disabled}
                aria-current={isSelected ? 'step' : undefined}
                onClick={() => onSelectStage(stage)}
                className={cn(
                  'flex h-full w-full flex-col items-start gap-2 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-card',
                  isSelected && 'border-primary bg-muted/50',
                )}
              >
                <span className="text-sm font-medium">{t(`${stage}.title`)}</span>
                <Badge variant={STATUS_BADGE_VARIANT[status]}>{t(`status.${status}`)}</Badge>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

type StudioStagePanelProps = {
  stage: Exclude<StudioStageId, 'final_ad'>;
  planVersion: number;
  planDays: number;
  planTotal: number;
  hasCreativeSet: boolean;
  onContinue: (nextStage: StudioStageId) => void;
  onSkipToFinalAd: () => void;
};

/**
 * Detail panel for stages 1–5 (`Brief`, `Strategy`, `Background`, `Product`, `Composite`) with
 * one primary step-forward action and a secondary **Skip to Final Ad** button.
 */
export function StudioStagePanel({
  stage,
  planVersion,
  planDays,
  planTotal,
  hasCreativeSet,
  onContinue,
  onSkipToFinalAd,
}: StudioStagePanelProps) {
  const t = useTranslations('adminStudio.stages');
  const nextIndex = STUDIO_STAGE_ORDER.indexOf(stage) + 1;
  const nextStage = STUDIO_STAGE_ORDER[nextIndex] ?? 'final_ad';

  const summary =
    stage === 'strategy'
      ? t('strategy.summary', {
          version: planVersion,
          days: planDays,
          budget: formatBdt(planTotal),
        })
      : t(`${stage}.summary`);

  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border bg-muted/20 p-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">{t(`${stage}.title`)}</h3>
        <p className="text-sm text-muted-foreground">{summary}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {hasCreativeSet ? (
          <Button onClick={() => onContinue('final_ad')}>
            {t('goToFinalAd')}
            <ArrowRight className="size-4" />
          </Button>
        ) : (
          <>
            <Button onClick={() => onContinue(nextStage)}>
              {t('continueTo', { stage: t(`${nextStage}.title`) })}
              <ArrowRight className="size-4" />
            </Button>
            <Button variant="outline" onClick={onSkipToFinalAd}>
              <SkipForward className="size-4" />
              {t('skipToFinalAd')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
