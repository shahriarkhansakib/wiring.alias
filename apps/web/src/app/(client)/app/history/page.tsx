import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { ClientHistory } from './_components/client-history';

export const generateMetadata = () => screenMetadata('appHistory');

/** What Alias knows and the past runs (docs/screen-map.md, `/app/history`). */
export default async function ClientHistoryPage() {
  const t = await getTranslations('screens.titles');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appHistory')}</h1>
      <ClientHistory />
    </div>
  );
}
