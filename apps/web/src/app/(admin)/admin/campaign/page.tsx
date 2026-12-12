import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { AdminCampaignWorkspace } from './_components/admin-campaign-workspace';
import { CampaignHierarchyDirectory } from './_components/campaign-hierarchy-directory';

export const generateMetadata = () => screenMetadata('adminCampaignWorkspace');

/**
 * Unified Admin Campaign area (`/admin/campaign`):
 * - Without `?client=`, shows the hierarchical Client → Campaign/Run directory.
 * - With `?client=<id>`, opens the 5-step Campaign Workspace for that client.
 */
export default async function AdminCampaignPage({ searchParams }: PageProps<'/admin/campaign'>) {
  const [t, { client, step }] = await Promise.all([
    getTranslations('screens.titles'),
    searchParams,
  ]);
  const clientId = typeof client === 'string' && client.length > 0 ? client : null;
  const stepParam = typeof step === 'string' ? step : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('adminCampaignWorkspace')}</h1>
      {clientId ? (
        <AdminCampaignWorkspace initialClientId={clientId} initialStep={stepParam} />
      ) : (
        <CampaignHierarchyDirectory />
      )}
    </div>
  );
}
