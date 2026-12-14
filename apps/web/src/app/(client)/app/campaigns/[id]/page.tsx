import { RecordAccess } from '@/components/shell/record-access';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { ClientCampaignWorkspace } from '../_components/client-campaign-workspace';

export const generateMetadata = () => screenMetadata('appCampaign');

/**
 * One campaign inside the 6-stage Client Campaign Workspace (`/app/campaigns/[id]`). The `<h1>`
 * is the campaign's name, rendered by `ClientCampaignWorkspace` once `RecordAccess` has found it.
 */
export default async function ClientCampaignPage({
  params,
  searchParams,
}: PageProps<'/app/campaigns/[id]'>) {
  const [{ id }, { step }] = await Promise.all([params, searchParams]);
  const stepParam = typeof step === 'string' ? step : null;

  return (
    <RecordAccess area="client" kind="campaign" id={id}>
      <ClientCampaignWorkspace campaignId={id} initialStep={stepParam} />
    </RecordAccess>
  );
}
