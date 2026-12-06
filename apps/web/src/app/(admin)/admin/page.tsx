import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminDashboard');

export default function AdminDashboardPage() {
  return <ScreenPlaceholder screen="adminDashboard" />;
}
