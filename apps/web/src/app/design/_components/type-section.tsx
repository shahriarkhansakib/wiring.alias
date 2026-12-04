import { formatBdt } from '@alias/contracts';
import { getTranslations } from 'next-intl/server';
import { DesignSection } from './design-section';

// Full class names (not built from strings) so Tailwind finds them when it scans the source.
const TYPE_SCALE = [
  { name: 'text-xs', size: '12px', className: 'text-xs' },
  { name: 'text-sm', size: '14px', className: 'text-sm' },
  { name: 'text-base', size: '16px', className: 'text-base' },
  { name: 'text-lg', size: '18px', className: 'text-lg' },
  { name: 'text-xl', size: '20px', className: 'text-xl' },
  { name: 'text-2xl', size: '24px', className: 'text-2xl' },
  { name: 'text-3xl', size: '30px', className: 'text-3xl' },
  { name: 'text-4xl', size: '36px', className: 'text-4xl' },
] as const;

/** The money sample: 125000 poisha, formatted for display only. */
const SAMPLE_AMOUNT_IN_POISHA = 125_000;

export async function TypeSection() {
  const t = await getTranslations('design.type');

  return (
    <DesignSection id="type" title={t('title')} howToUse={t('howToUse')}>
      <ul className="flex flex-col gap-3">
        {TYPE_SCALE.map(({ name, size, className }) => (
          <li key={name} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <code className="w-32 shrink-0 font-mono text-xs text-muted-foreground">
              {name} · {size}
            </code>
            <span className={className}>{t('sample')}</span>
          </li>
        ))}
      </ul>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('clientBody')}</dt>
          <dd className="text-base">{t('sample')}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('adminBody')}</dt>
          <dd className="text-sm">{t('sample')}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('money')}</dt>
          <dd className="text-2xl font-semibold tabular-nums" data-testid="money-sample">
            {formatBdt(SAMPLE_AMOUNT_IN_POISHA)}
          </dd>
        </div>
      </dl>
    </DesignSection>
  );
}
