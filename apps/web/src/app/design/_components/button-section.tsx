import { Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { DesignSection } from './design-section';
import { LoadingButtonDemo } from './loading-button-demo';

const VARIANTS = ['primary', 'secondary', 'outline', 'ghost', 'destructive', 'link'] as const;
const SIZES = ['sm', 'md', 'lg'] as const;

/** Every Button variant in its normal, disabled and loading state, then every size. */
export async function ButtonSection() {
  const t = await getTranslations('design.buttons');

  return (
    <DesignSection id="buttons" title={t('title')} howToUse={t('howToUse')}>
      <ul className="flex flex-col gap-3">
        {VARIANTS.map((variant) => (
          <li key={variant} className="flex flex-wrap items-center gap-3">
            <code className="w-24 shrink-0 font-mono text-xs text-muted-foreground">{variant}</code>
            <Button variant={variant}>{t(`variants.${variant}`)}</Button>
            <Button variant={variant} disabled>
              {t('disabled')}
            </Button>
            <Button variant={variant} loading>
              {t('loading')}
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        {SIZES.map((size) => (
          <Button key={size} size={size} variant="outline">
            {t(`sizes.${size}`)}
          </Button>
        ))}
        <Button size="icon" variant="outline" aria-label={t('iconLabel')}>
          <Plus aria-hidden="true" />
        </Button>
        <Button size="icon" variant="outline" aria-label={t('iconLabel')} loading>
          <Plus aria-hidden="true" />
        </Button>
      </div>
      <LoadingButtonDemo />
    </DesignSection>
  );
}
