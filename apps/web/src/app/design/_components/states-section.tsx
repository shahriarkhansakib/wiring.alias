import { FileText } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/empty-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { DesignSection } from './design-section';
import { RetryDemo } from './retry-demo';

/** EmptyState with an action, LoadingState and ErrorState (with a retry counter). */
export async function StatesSection() {
  const t = await getTranslations('design.states');

  return (
    <DesignSection id="states" title={t('title')} howToUse={t('howToUse')}>
      <div className="grid gap-6 md:grid-cols-3">
        <EmptyState
          icon={FileText}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={<Button variant="outline">{t('emptyAction')}</Button>}
        />
        <LoadingState label={t('loadingLabel')} />
        <RetryDemo />
      </div>
    </DesignSection>
  );
}
