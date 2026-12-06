import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminInbox');

export default function AdminInboxPage() {
  return <ScreenPlaceholder screen="adminInbox" />;
}
