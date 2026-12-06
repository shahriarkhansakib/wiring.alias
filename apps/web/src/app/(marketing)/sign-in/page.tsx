import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SignInPanel } from './_components/sign-in-panel';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('signIn');
  return { title: t('metaTitle') };
}

/** The fake sign-in (docs/screen-map.md, `/sign-in`): by email, or by picking a demo persona. */
export default async function SignInPage() {
  const t = await getTranslations('signIn');

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <SignInPanel />
    </main>
  );
}
