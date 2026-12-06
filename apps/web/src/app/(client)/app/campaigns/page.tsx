import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appCampaigns');

export default function ClientCampaignsPage() {
  return <ScreenPlaceholder screen="appCampaigns" />;
}
