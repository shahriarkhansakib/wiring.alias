import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { AdminCampaignWorkspace } from './_components/admin-campaign-workspace';
import { CampaignHierarchyDirectory } from './_components/campaign-hierarchy-directory';
import { DemoAdminCampaignWorkspace } from './_components/demo-admin-campaign-workspace';

export const generateMetadata = () => screenMetadata('adminCampaignWorkspace');

/**
 * Admin Campaign area (`/admin/campaign`):
 * - With `?campaign=<id>`, renders the API-backed 4-step `AdminCampaignWorkspace` directly so the
 *   workspace (or `PageNotFound`) owns the page `<h1>`.
 * - With legacy `?client=<slug>`, renders `DemoAdminCampaignWorkspace` (keeps the still-mocked
 *   brief/plan/creatives/board links working until B3 migrates them).
 * - Otherwise shows the API-backed campaign directory across all organisations.
 */
export default async function AdminCampaignPage({ searchParams }: PageProps<'/admin/campaign'>) {
  const [t, { organisation, campaign, client, step, plan }] = await Promise.all([
    getTranslations('screens.titles'),
    searchParams,
  ]);
  const organisationId =
    typeof organisation === 'string' && organisation.length > 0 ? organisation : null;
  const campaignId = typeof campaign === 'string' && campaign.length > 0 ? campaign : null;
  const clientId = typeof client === 'string' && client.length > 0 ? client : null;
  const stepParam = typeof step === 'string' ? step : null;
  const planId = typeof plan === 'string' && plan.length > 0 ? plan : null;

  if (campaignId) {
    return (
      <AdminCampaignWorkspace
        campaignId={campaignId}
        organisationId={organisationId}
        initialStep={stepParam}
        selectedPlanId={planId}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('adminCampaignWorkspace')}</h1>
      {clientId ? (
        <DemoAdminCampaignWorkspace initialClientId={clientId} initialStep={stepParam} />
      ) : (
        <CampaignHierarchyDirectory />
      )}
    </div>
  );
}
