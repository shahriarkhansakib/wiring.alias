import { RecordAccess } from '@/components/shell/record-access';
import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminCampaign');

export default async function AdminCampaignPage({ params }: PageProps<'/admin/campaigns/[id]'>) {
  const { id } = await params;
  return (
    <RecordAccess area="admin" kind="campaign" id={id}>
      <ScreenPlaceholder screen="adminCampaign" />
    </RecordAccess>
  );
}
