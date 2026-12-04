import { getTranslations } from 'next-intl/server';
import { Money } from '@/components/money';
import { DesignSection } from './design-section';

/** Money at three sizes, with zero and a crore-range amount. */
export async function MoneySection() {
  const t = await getTranslations('design.money');

  return (
    <DesignSection id="money" title={t('title')} howToUse={t('howToUse')}>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('large')}</dt>
          <dd className="text-2xl font-semibold" data-testid="money-sample">
            <Money amount={125_000} />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('zero')}</dt>
          <dd className="text-base">
            <Money amount={0} />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{t('crore')}</dt>
          <dd className="text-sm">
            <Money amount={1_234_567_890} />
          </dd>
        </div>
      </dl>
    </DesignSection>
  );
}
