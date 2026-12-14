import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HomeOverview } from './_components/home-overview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t('titles.appHome') }) };
}

/** Home (docs/screen-map.md, `/app`): AI Marketing Workspace dashboard for the client. */
export default async function ClientHomePage() {
  const t = await getTranslations('clientHome');

  return <HomeOverview title={t('title')} />;
}
