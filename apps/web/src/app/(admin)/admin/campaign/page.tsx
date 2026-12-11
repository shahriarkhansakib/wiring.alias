import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { AdminCampaignWorkspace } from './_components/admin-campaign-workspace';

export const generateMetadata = () => screenMetadata('adminCampaignWorkspace');

/** Unified Admin Campaign workspace (`/admin/campaign`). */
export default async function AdminCampaignPage({ searchParams }: PageProps<'/admin/campaign'>) {
  const [t, { client, step }] = await Promise.all([
    getTranslations('screens.titles'),
    searchParams,
  ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('adminCampaignWorkspace')}</h1>
      <AdminCampaignWorkspace
        initialClientId={typeof client === 'string' ? client : null}
        initialStep={typeof step === 'string' ? step : null}
      />
    </div>
  );
}
