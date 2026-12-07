import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientCampaigns } from './_components/client-campaigns';

export const generateMetadata = () => screenMetadata('appCampaigns');

/** The workspace's campaigns (docs/screen-map.md, `/app/campaigns`). */
export default async function ClientCampaignsPage() {
  const t = await getTranslations('screens.titles');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appCampaigns')}</h1>
      <ClientCampaigns />
    </div>
  );
}
