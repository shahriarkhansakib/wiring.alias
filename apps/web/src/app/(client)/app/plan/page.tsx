import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appPlan');

export default function ClientPlanPage() {
  return <ScreenPlaceholder screen="appPlan" />;
}
