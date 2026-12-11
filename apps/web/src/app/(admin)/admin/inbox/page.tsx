import { screenMetadata } from '@/components/shell/screen-metadata';
import { OperatorInbox } from './_components/operator-inbox';

export const generateMetadata = () => screenMetadata('adminInbox');

/**
 * The operator inbox (docs/screen-map.md, `/admin/inbox`). The selected conversation is in the
 * URL (`?conversation=<id>`), so a client's **Open conversation** can link straight to it.
 */
export default async function AdminInboxPage({ searchParams }: PageProps<'/admin/inbox'>) {
  const { conversation } = await searchParams;
  return <OperatorInbox selectedId={typeof conversation === 'string' ? conversation : null} />;
}
