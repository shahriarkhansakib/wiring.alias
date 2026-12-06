import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appBrief');

export default function ClientBriefPage() {
  return <ScreenPlaceholder screen="appBrief" />;
}
