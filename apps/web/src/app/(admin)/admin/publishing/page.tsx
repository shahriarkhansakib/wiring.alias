import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminPublishing');

export default function AdminPublishingPage() {
  return <ScreenPlaceholder screen="adminPublishing" />;
}
