import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ClientChat } from './_components/client-chat';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t('titles.appChat') }) };
}

/** The client's conversation with Alias (docs/screen-map.md, `/app/chat`). */
export default async function ClientChatPage() {
  const t = await getTranslations('clientChat');

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <ClientChat />
    </div>
  );
}
