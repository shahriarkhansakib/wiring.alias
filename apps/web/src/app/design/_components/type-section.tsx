import { getTranslations } from 'next-intl/server';
import { DesignSection } from './design-section';

// Full class names (not built from strings) so Tailwind finds them when it scans the source.
// Sizes are not repeated here (they live in tokens.css): 12px for text-xs up to 36px for text-4xl.
const TYPE_SCALE = [
  { name: 'text-xs', className: 'text-xs' },
  { name: 'text-sm', className: 'text-sm' },
  { name: 'text-base', className: 'text-base' },
  { name: 'text-lg', className: 'text-lg' },
  { name: 'text-xl', className: 'text-xl' },
  { name: 'text-2xl', className: 'text-2xl' },
  { name: 'text-3xl', className: 'text-3xl' },
  { name: 'text-4xl', className: 'text-4xl' },
] as const;

export async function TypeSection() {
  const t = await getTranslations('design.type');

  return (
    <DesignSection id="type" title={t('title')} howToUse={t('howToUse')}>
      <ul className="flex flex-col gap-3">
        {TYPE_SCALE.map(({ name, className }) => (
          <li key={name} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <code className="w-32 shrink-0 font-mono text-xs text-muted-foreground">{name}</code>
            <span className={className}>{t('sample')}</span>
          </li>
        ))}
      </ul>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('clientBody')}</dt>
          <dd className="text-base">{t('sample')}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('adminBody')}</dt>
          <dd className="text-sm">{t('sample')}</dd>
        </div>
      </dl>
    </DesignSection>
  );
}
