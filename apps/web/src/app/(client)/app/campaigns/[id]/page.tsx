import { PageNotFound } from '@/components/shell/page-not-found';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { isApiUuid } from '@/lib/client-campaigns-api';
import { ClientCampaignWorkspace } from '../_components/client-campaign-workspace';

export const generateMetadata = () => screenMetadata('appCampaign');

/**
 * One campaign in the four-step workspace (`/app/campaigns/[id]`). A campaign of another
 * organisation, and an id that is not a UUID, both show "Page not found".
 */
export default async function ClientCampaignPage({
  params,
  searchParams,
}: PageProps<'/app/campaigns/[id]'>) {
  const [{ id }, { org, step, plan }] = await Promise.all([params, searchParams]);
  if (!isApiUuid(id)) return <PageNotFound />;

  return (
    <ClientCampaignWorkspace
      campaignId={id}
      organisationId={typeof org === 'string' && org.length > 0 ? org : null}
      initialStep={typeof step === 'string' ? step : null}
      selectedPlanId={typeof plan === 'string' && plan.length > 0 ? plan : null}
    />
  );
}
