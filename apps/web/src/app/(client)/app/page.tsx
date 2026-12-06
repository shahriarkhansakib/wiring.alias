import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HomeOverview } from './_components/home-overview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t('titles.appHome') }) };
}

/** Home (docs/screen-map.md, `/app`): the current run's progress and the client's next step. */
export default async function ClientHomePage() {
  const t = await getTranslations('clientHome');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <HomeOverview />
    </div>
  );
}
