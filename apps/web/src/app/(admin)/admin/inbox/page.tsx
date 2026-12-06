import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { OperatorInbox } from './_components/operator-inbox';

export const generateMetadata = () => screenMetadata('adminInbox');

/**
 * The operator inbox (docs/screen-map.md, `/admin/inbox`). The selected conversation is in the
 * URL (`?conversation=<id>`), so a client's **Open conversation** can link straight to it.
 */
export default async function AdminInboxPage({ searchParams }: PageProps<'/admin/inbox'>) {
  const t = await getTranslations('adminInbox');
  const { conversation } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <OperatorInbox selectedId={typeof conversation === 'string' ? conversation : null} />
    </div>
  );
}
