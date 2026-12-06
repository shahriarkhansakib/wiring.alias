import { RecordAccess } from '@/components/shell/record-access';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientDetail } from './_components/client-detail';

export const generateMetadata = () => screenMetadata('adminClient');

/** One client (docs/screen-map.md, `/admin/clients/[id]`): read-only tabs. */
export default async function AdminClientPage({ params }: PageProps<'/admin/clients/[id]'>) {
  const { id } = await params;
  return (
    <RecordAccess area="admin" kind="organisation" id={id}>
      <ClientDetail organisationId={id} />
    </RecordAccess>
  );
}
