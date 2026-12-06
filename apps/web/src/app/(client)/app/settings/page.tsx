import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appSettings');

export default function ClientSettingsPage() {
  return <ScreenPlaceholder screen="appSettings" />;
}
