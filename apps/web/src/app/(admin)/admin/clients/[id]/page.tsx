import { RecordAccess } from '@/components/shell/record-access';
import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminClient');

export default async function AdminClientPage({ params }: PageProps<'/admin/clients/[id]'>) {
  const { id } = await params;
  return (
    <RecordAccess area="admin" kind="organisation" id={id}>
      <ScreenPlaceholder screen="adminClient" />
    </RecordAccess>
  );
}
