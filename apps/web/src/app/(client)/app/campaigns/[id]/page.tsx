import { RecordAccess } from '@/components/shell/record-access';
import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appCampaign');

export default async function ClientCampaignPage({ params }: PageProps<'/app/campaigns/[id]'>) {
  const { id } = await params;
  return (
    <RecordAccess area="client" kind="campaign" id={id}>
      <ScreenPlaceholder screen="appCampaign" />
    </RecordAccess>
  );
}
