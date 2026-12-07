import { RecordAccess } from '@/components/shell/record-access';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { StaffCampaign } from './_components/staff-campaign';

export const generateMetadata = () => screenMetadata('adminCampaign');

/**
 * One campaign and its insights for staff (docs/screen-map.md, `/admin/campaigns/[id]`). The
 * `<h1>` is the campaign's name, rendered by `StaffCampaign` once `RecordAccess` has found it.
 */
export default async function AdminCampaignPage({ params }: PageProps<'/admin/campaigns/[id]'>) {
  const { id } = await params;
  return (
    <RecordAccess area="admin" kind="campaign" id={id}>
      <StaffCampaign campaignId={id} />
    </RecordAccess>
  );
}
