import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { BudgetPlanner } from './_components/budget-planner';

export const generateMetadata = () => screenMetadata('adminPlanner');

/** The AG-4 budget planner (docs/screen-map.md, `/admin/planner`). The selected run is `?run=`. */
export default async function AdminPlannerPage({ searchParams }: PageProps<'/admin/planner'>) {
  const t = await getTranslations('adminPlanner');
  const { run } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <BudgetPlanner selectedRunId={typeof run === 'string' ? run : null} />
    </div>
  );
}
