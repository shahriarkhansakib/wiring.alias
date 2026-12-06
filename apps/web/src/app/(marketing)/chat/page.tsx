import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { IntakeChat } from './_components/intake-chat';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('screens');
  return { title: t('metaTitle', { title: t('titles.chat') }) };
}

/** The free intake chat (docs/screen-map.md, `/chat`). The conversation lives in the browser. */
export default async function IntakeChatPage() {
  const t = await getTranslations('intakeChat');

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <IntakeChat />
    </main>
  );
}
