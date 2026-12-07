import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { StaffDashboard } from './_components/staff-dashboard';

export const generateMetadata = () => screenMetadata('adminDashboard');

/** The admin dashboard (docs/screen-map.md, `/admin`): what is waiting for staff. */
export default async function AdminDashboardPage() {
  const t = await getTranslations('adminDashboard');
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <StaffDashboard />
    </div>
  );
}
