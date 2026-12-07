import { RecordAccess } from '@/components/shell/record-access';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientCampaign } from './_components/client-campaign';

export const generateMetadata = () => screenMetadata('appCampaign');

/**
 * One campaign and its results (docs/screen-map.md, `/app/campaigns/[id]`). The `<h1>` is the
 * campaign's name, rendered by `ClientCampaign` once `RecordAccess` has found it (its "not found"
 * has its own heading).
 */
export default async function ClientCampaignPage({ params }: PageProps<'/app/campaigns/[id]'>) {
  const { id } = await params;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <RecordAccess area="client" kind="campaign" id={id}>
        <ClientCampaign campaignId={id} />
      </RecordAccess>
    </div>
  );
}
