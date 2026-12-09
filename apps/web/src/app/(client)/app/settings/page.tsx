import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { ClientSettings } from './_components/client-settings';

export const generateMetadata = () => screenMetadata('appSettings');

/** Settings: the Meta connection and the profile (docs/screen-map.md, `/app/settings`). */
export default async function ClientSettingsPage() {
  const t = await getTranslations('screens.titles');

  return <ClientSettings title={t('appSettings')} />;
}
