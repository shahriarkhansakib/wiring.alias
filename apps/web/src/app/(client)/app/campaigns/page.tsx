import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { ClientCampaigns } from './_components/client-campaigns';

export const generateMetadata = () => screenMetadata('appCampaigns');

/** The client's campaigns (`/app/campaigns`). `?org=<uuid>` opens that workspace. */
export default async function ClientCampaignsPage({ searchParams }: PageProps<'/app/campaigns'>) {
  const [t, { org }] = await Promise.all([getTranslations('screens.titles'), searchParams]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appCampaigns')}</h1>
      <ClientCampaigns initialOrgId={typeof org === 'string' && org.length > 0 ? org : null} />
    </div>
  );
}
