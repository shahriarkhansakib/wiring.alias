import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminClients');

export default function AdminClientsPage() {
  return <ScreenPlaceholder screen="adminClients" />;
}
