import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appCreatives');

export default function ClientCreativesPage() {
  return <ScreenPlaceholder screen="appCreatives" />;
}
