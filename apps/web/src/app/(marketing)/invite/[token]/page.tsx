import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { InviteAcceptCard } from './_components/invite-accept-card';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('staffInvite');
  return { title: t('metaTitle') };
}

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

export default async function InvitePage({ params }: InvitePageProps) {
  const t = await getTranslations('staffInvite');
  const { token } = await params;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
      </div>
      <InviteAcceptCard token={token} />
    </main>
  );
}
