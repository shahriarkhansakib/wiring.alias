import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appHome');

export default function ClientHomePage() {
  return <ScreenPlaceholder screen="appHome" />;
}
