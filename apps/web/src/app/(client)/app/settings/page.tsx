import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientSettings } from './_components/client-settings';

export const generateMetadata = () => screenMetadata('appSettings');

/** Settings: the Meta connection and the profile (docs/screen-map.md, `/app/settings`). */
export default async function ClientSettingsPage() {
  const t = await getTranslations('screens.titles');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appSettings')}</h1>
      <ClientSettings />
    </div>
  );
}
