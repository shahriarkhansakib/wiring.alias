import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminStudio');

export default function AdminStudioPage() {
  return <ScreenPlaceholder screen="adminStudio" />;
}
