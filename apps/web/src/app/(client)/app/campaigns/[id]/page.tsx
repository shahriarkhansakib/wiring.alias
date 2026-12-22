import { RecordAccess } from '@/components/shell/record-access';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { isApiUuid } from '@/lib/client-campaigns-api';
import {
  ClientCampaignWorkspace,
  DemoClientCampaignWorkspace,
} from '../_components/client-campaign-workspace';

export const generateMetadata = () => screenMetadata('appCampaign');

/**
 * One campaign inside the four-step Client Campaign Workspace (`/app/campaigns/[id]`):
 * - Real API UUIDs load directly from `GET /api/v1/organisations/{orgId}/campaigns/{id}` (with
 *   404/cross-tenant rendered as `PageNotFound`).
 * - Legacy demo slugs (`campaign-1`, `campaign-shapla-1`, etc.) fall back to `RecordAccess` +
 *   `DemoClientCampaignWorkspace` until B3 migrates results/brief/plan/creatives.
 */
export default async function ClientCampaignPage({
  params,
  searchParams,
}: PageProps<'/app/campaigns/[id]'>) {
  const [{ id }, { org, step, plan }] = await Promise.all([params, searchParams]);
  const orgParam = typeof org === 'string' && org.length > 0 ? org : null;
  const stepParam = typeof step === 'string' ? step : null;
  const planId = typeof plan === 'string' && plan.length > 0 ? plan : null;

  if (isApiUuid(id)) {
    return (
      <ClientCampaignWorkspace
        campaignId={id}
        organisationId={orgParam}
        initialStep={stepParam}
        selectedPlanId={planId}
      />
    );
  }

  return (
    <RecordAccess area="client" kind="campaign" id={id}>
      <DemoClientCampaignWorkspace campaignId={id} initialStep={stepParam} />
    </RecordAccess>
  );
}
