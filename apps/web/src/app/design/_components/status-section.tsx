import { ApprovalStatusSchema } from '@alias/contracts';
import { getTranslations } from 'next-intl/server';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { Stepper, type StepState } from '@/components/stepper';
import { DesignSection } from './design-section';

const STEP_KEYS = ['brief', 'budget', 'creatives', 'launch'] as const;

/** The Stepper at each position: which step is current (-1: none, every step complete). */
const STEPPERS = [
  { key: 'stepperFirst', current: 0 },
  { key: 'stepperMiddle', current: 1 },
  { key: 'stepperLast', current: 3 },
  { key: 'stepperDone', current: 4 },
] as const;

function stateOf(index: number, current: number): StepState {
  if (index < current) return 'complete';
  return index === current ? 'current' : 'upcoming';
}

/** Every ApprovalStatusBadge, then the Stepper with the first, a middle, the last and no step current. */
export async function StatusSection() {
  const t = await getTranslations('design.status');

  return (
    <DesignSection id="status" title={t('title')} howToUse={t('howToUse')}>
      <ul className="flex flex-wrap gap-3">
        {ApprovalStatusSchema.options.map((status) => (
          <li key={status}>
            <ApprovalStatusBadge status={status} />
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-6">
        {STEPPERS.map(({ key, current }) => (
          <li key={key} data-testid={key} className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{t(key)}</p>
            <Stepper
              steps={STEP_KEYS.map((step, index) => ({
                label: t(`steps.${step}`),
                state: stateOf(index, current),
              }))}
            />
          </li>
        ))}
      </ul>
    </DesignSection>
  );
}
