import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientCreatives } from './_components/client-creatives';

export const generateMetadata = () => screenMetadata('appCreatives');

/** The client's creatives review (docs/screen-map.md, `/app/creatives`). */
export default async function ClientCreativesPage() {
  const t = await getTranslations('screens.titles');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appCreatives')}</h1>
      <ClientCreatives />
    </div>
  );
}
