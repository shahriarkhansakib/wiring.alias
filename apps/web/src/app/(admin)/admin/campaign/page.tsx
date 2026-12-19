import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { AdminCampaignWorkspace } from './_components/admin-campaign-workspace';
import { CampaignHierarchyDirectory } from './_components/campaign-hierarchy-directory';

export const generateMetadata = () => screenMetadata('adminCampaignWorkspace');

/**
 * Admin Campaign area (`/admin/campaign`):
 * - Without `?campaign=`, lists campaigns across all client organisations from the API.
 * - With `?campaign=<id>` (and optional `&organisation=<id>&step=<step>`), opens the four-step
 *   workspace (`Brief`, `Budget`, `Creatives`, `Live`) landed on the campaign's current step.
 */
export default async function AdminCampaignPage({ searchParams }: PageProps<'/admin/campaign'>) {
  const [t, { organisation, campaign, step }] = await Promise.all([
    getTranslations('screens.titles'),
    searchParams,
  ]);
  const organisationId =
    typeof organisation === 'string' && organisation.length > 0 ? organisation : null;
  const campaignId = typeof campaign === 'string' && campaign.length > 0 ? campaign : null;
  const stepParam = typeof step === 'string' ? step : null;

  if (campaignId) {
    return (
      <AdminCampaignWorkspace
        key={campaignId}
        organisationId={organisationId}
        campaignId={campaignId}
        initialStep={stepParam}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('adminCampaignWorkspace')}</h1>
      <CampaignHierarchyDirectory />
    </div>
  );
}
