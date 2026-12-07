import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientPlan } from './_components/client-plan';

export const generateMetadata = () => screenMetadata('appPlan');

/** The client's budget plan review (docs/screen-map.md, `/app/plan`). */
export default async function ClientPlanPage() {
  const t = await getTranslations('screens.titles');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appPlan')}</h1>
      <ClientPlan />
    </div>
  );
}
