import { screenMetadata } from '@/components/shell/screen-metadata';
import { OperatorInbox } from './_components/operator-inbox';

export const generateMetadata = () => screenMetadata('adminInbox');

/**
 * Full-page operator inbox (`/admin/inbox`). Selected conversation is in the URL
 * (`?conversation=<id>`), so a client's **Open conversation** / **Ask in chat** links straight to
 * it; main admin navigation is hidden here with a **Return to dashboard** link back to `/admin`.
 */
export default async function AdminInboxPage({ searchParams }: PageProps<'/admin/inbox'>) {
  const { conversation } = await searchParams;
  return <OperatorInbox selectedId={typeof conversation === 'string' ? conversation : null} />;
}
