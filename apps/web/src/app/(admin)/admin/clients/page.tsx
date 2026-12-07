import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientList } from './_components/client-list';

export const generateMetadata = () => screenMetadata('adminClients');

/** The clients the staff member may see (docs/screen-map.md, `/admin/clients`, D2). */
export default async function AdminClientsPage() {
  const t = await getTranslations('adminClients');
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <ClientList />
    </div>
  );
}
