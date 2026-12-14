import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ClientChat } from './_components/client-chat';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t('titles.appChat') }) };
}

/** The client's full-screen two-panel campaign inbox (docs/screen-map.md, `/app/chat`). */
export default async function ClientChatPage() {
  const t = await getTranslations('clientChat');

  return <ClientChat title={t('title')} />;
}
