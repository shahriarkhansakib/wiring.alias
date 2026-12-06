import { RecordAccess } from '@/components/shell/record-access';
import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminBrief');

export default async function AdminBriefPage({ params }: PageProps<'/admin/briefs/[id]'>) {
  const { id } = await params;
  return (
    <RecordAccess area="admin" kind="brief" id={id}>
      <ScreenPlaceholder screen="adminBrief" />
    </RecordAccess>
  );
}
