import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { ClientCampaignWorkspace } from './_components/client-campaign-workspace';
import { ClientCampaigns } from './_components/client-campaigns';

export const generateMetadata = () => screenMetadata('appCampaigns');

/**
 * The client's campaigns (`/app/campaigns`):
 * - Without `?org=` or `?run=`, shows the Campaigns Table listing all of the client's businesses.
 * - With `?org=<id>` or `?run=<runId>`, opens the 6-stage Client Campaign Workspace.
 */
export default async function ClientCampaignsPage({ searchParams }: PageProps<'/app/campaigns'>) {
  const [t, { org, run, step }] = await Promise.all([
    getTranslations('screens.titles'),
    searchParams,
  ]);
  const orgId = typeof org === 'string' && org.length > 0 ? org : null;
  const runId = typeof run === 'string' && run.length > 0 ? run : null;
  const stepParam = typeof step === 'string' ? step : null;

  if (orgId || runId) {
    return (
      <ClientCampaignWorkspace
        organisationId={orgId ?? undefined}
        runId={runId ?? undefined}
        initialStep={stepParam}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appCampaigns')}</h1>
      <ClientCampaigns />
    </div>
  );
}
