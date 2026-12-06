import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appHistory');

export default function ClientHistoryPage() {
  return <ScreenPlaceholder screen="appHistory" />;
}
