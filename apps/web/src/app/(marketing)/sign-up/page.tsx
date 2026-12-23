import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { sanitizeNextPath } from '@/lib/safe-redirect';
import { SignUpForm } from './_components/sign-up-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('signUp');
  return { title: t('metaTitle') };
}

type SignUpPageProps = {
  searchParams: Promise<{ next?: string | string[]; email?: string | string[] }>;
};

export default async function SignUpPage({ searchParams }: SignUpPageProps) {
  const t = await getTranslations('signUp');
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);
  const initialEmail = typeof params.email === 'string' ? params.email.trim() : '';

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
      </div>
      <SignUpForm nextPath={nextPath} initialEmail={initialEmail} />
    </main>
  );
}
