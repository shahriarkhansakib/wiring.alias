import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminPlanner');

export default function AdminPlannerPage() {
  return <ScreenPlaceholder screen="adminPlanner" />;
}
