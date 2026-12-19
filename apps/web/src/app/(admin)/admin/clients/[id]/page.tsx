import { screenMetadata } from '@/components/shell/screen-metadata';
import { ClientDetail } from './_components/client-detail';

export const generateMetadata = () => screenMetadata('adminClient');

/** One client (docs/screen-map.md, `/admin/clients/[id]`): backed by `/api/v1/organisations/{id}`. */
export default async function AdminClientPage({ params }: PageProps<'/admin/clients/[id]'>) {
  const { id } = await params;
  return <ClientDetail organisationId={id} />;
}
