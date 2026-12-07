import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientBrief } from './_components/client-brief';

export const generateMetadata = () => screenMetadata('appBrief');

/** The client's brief review (docs/screen-map.md, `/app/brief`). */
export default async function ClientBriefPage() {
  const t = await getTranslations('screens.titles');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appBrief')}</h1>
      <ClientBrief />
    </div>
  );
}
