import { getTranslations } from 'next-intl/server';
import { DesignSection } from './design-section';

const RADII = [
  { name: 'rounded-sm', className: 'rounded-sm' },
  { name: 'rounded-md', className: 'rounded-md' },
  { name: 'rounded-lg', className: 'rounded-lg' },
  { name: 'rounded-xl', className: 'rounded-xl' },
  { name: 'rounded-2xl', className: 'rounded-2xl' },
  { name: 'rounded-full', className: 'rounded-full' },
] as const;

const SHADOWS = [
  { name: 'shadow-sm', className: 'rounded-lg shadow-sm' },
  { name: 'shadow-md', className: 'rounded-lg shadow-md' },
  { name: 'shadow-lg', className: 'rounded-lg shadow-lg' },
] as const;

/** Radius and shadow scales, side by side as labelled tiles. */
export async function ShapeSection() {
  const t = await getTranslations('design.shape');

  return (
    <DesignSection id="shape" title={t('title')} howToUse={t('howToUse')}>
      <ul className="flex flex-wrap gap-4">
        {[...RADII, ...SHADOWS].map(({ name, className }) => (
          <li key={name} className="flex flex-col items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-16 border border-border bg-card ${className}`}
            />
            <code className="font-mono text-xs text-muted-foreground">{name}</code>
          </li>
        ))}
      </ul>
    </DesignSection>
  );
}
