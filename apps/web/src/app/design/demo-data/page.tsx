import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DemoPersonaList } from './_components/demo-persona-list';
import { DemoSessionCard } from './_components/demo-session-card';

/**
 * Internal check of the data layer's hook (`useDemoQuery`): the server renders only loading
 * states, the browser fills in demo data after hydration, and a change made in one component
 * shows in the other. Kept until skeleton A2's smoke tests take over the hydration check (see
 * src/lib/data/AGENTS.md). Not indexed, linked from nowhere.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('designDemoData');
  return {
    title: t('metaTitle'),
    robots: { index: false, follow: false },
  };
}

export default async function DemoDataPage() {
  const t = await getTranslations('designDemoData');

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-prose text-muted-foreground">{t('intro')}</p>
      </div>
      <DemoSessionCard />
      <DemoPersonaList />
    </main>
  );
}
