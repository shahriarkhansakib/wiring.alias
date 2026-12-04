import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui/badge';
import { DesignSection } from './design-section';

const VARIANTS = ['neutral', 'primary', 'success', 'warning', 'destructive', 'info'] as const;

/** Every Badge variant. */
export async function BadgeSection() {
  const t = await getTranslations('design.badges');

  return (
    <DesignSection id="badges" title={t('title')} howToUse={t('howToUse')}>
      <ul className="flex flex-wrap gap-3">
        {VARIANTS.map((variant) => (
          <li key={variant}>
            <Badge variant={variant}>{t(`variants.${variant}`)}</Badge>
          </li>
        ))}
      </ul>
    </DesignSection>
  );
}
